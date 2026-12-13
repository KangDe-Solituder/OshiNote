use reqwest::header::{HeaderMap, HeaderValue, DATE, ETAG, IF_MATCH, IF_NONE_MATCH, LAST_MODIFIED};
use reqwest::{Client, Method, StatusCode, Url};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;
use sqlx::Connection;
use tauri_plugin_sql::{DbInstances, DbPool};

const SYNC_REF_PATH: &str = "sync/v1/refs/main.json";
const REPOSITORY_PATH: &str = "repository.json";
const MAX_TEXT_OBJECT_BYTES: usize = 32 * 1024 * 1024;
const APP_DATABASE_URL: &str = "sqlite:oshinote.db";
const SYNC_DATABASE_BUSY_TIMEOUT_MS: u64 = 10_000;

#[derive(Debug, Clone, Deserialize)]
pub struct WebDavDataConfig {
    base_url: String,
    username: String,
    password: String,
    remote_path: String,
    allow_invalid_cert: bool,
}

#[derive(Debug, Serialize)]
pub struct WebDavRepositoryInspection {
    connected: bool,
    repository_initialized: bool,
    server_date: Option<String>,
    remote_updated_at: Option<String>,
    remote_head: Option<String>,
    remote_generation: Option<u64>,
    head_etag: Option<String>,
    supports_etag: bool,
    supports_move: bool,
}

#[derive(Debug, Serialize)]
pub struct WebDavTextObject {
    exists: bool,
    text: Option<String>,
    etag: Option<String>,
    last_modified: Option<String>,
    server_date: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct WebDavWriteResult {
    bytes: u64,
    etag: Option<String>,
    last_modified: Option<String>,
    server_date: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct SyncCacheSummary {
    bytes: u64,
    files: u64,
}

#[derive(Debug, Deserialize)]
pub struct SyncDatabaseStatement {
    query: String,
    values: Vec<JsonValue>,
}

#[tauri::command]
pub async fn execute_sync_transaction(
    db_instances: tauri::State<'_, DbInstances>,
    statements: Vec<SyncDatabaseStatement>,
) -> Result<(), String> {
    if statements.is_empty() {
        return Ok(());
    }

    let instances = db_instances.0.read().await;
    let database = instances
        .get(APP_DATABASE_URL)
        .ok_or_else(|| "The OshiNote database is not loaded.".to_string())?;
    let pool = match database {
        DbPool::Sqlite(pool) => pool,
        #[allow(unreachable_patterns)]
        _ => return Err("The OshiNote database is not SQLite.".to_string()),
    };
    let mut connection = pool
        .acquire()
        .await
        .map_err(|error| format!("Could not acquire the sync database connection: {error}"))?;

    sqlx::query(&format!(
        "PRAGMA busy_timeout = {SYNC_DATABASE_BUSY_TIMEOUT_MS}"
    ))
    .execute(&mut *connection)
    .await
    .map_err(|error| format!("Could not configure the sync database connection: {error}"))?;
    apply_statements(&mut connection, statements).await
}

fn validate_statements(statements: &[SyncDatabaseStatement]) -> Result<(), String> {
    const TABLES: &[&str] = &["oshis", "songbooks", "archives", "notes", "note_images", "illustrations", "journal_books", "journal_pages", "journal_items", "journal_images", "templates", "stamps", "resource_assets", "resource_versions", "oshi_schedules", "oshi_schedule_overrides", "settings"];
    if statements.len() > 100_000 { return Err("Transaction has too many operations.".into()); }
    let mut budget = 0usize;
    for statement in statements {
        budget = budget.saturating_add(statement.query.len()).saturating_add(serde_json::to_vec(&statement.values).map_err(|e| e.to_string())?.len());
        if budget > 256 * 1024 * 1024 { return Err("Transaction exceeds size limit.".into()); }
        let query = statement.query.to_ascii_lowercase();
        if query.contains(';') || query.contains("--") || query.contains("/*") { return Err("Only single data statements are allowed.".into()); }
        let words: Vec<&str> = query.split(|c: char| c.is_whitespace() || c == '(').filter(|s| !s.is_empty()).collect();
        let table = match words.first().copied() {
            Some("update") => words.get(1).copied(),
            Some("insert") => words.iter().position(|s| *s == "into").and_then(|i| words.get(i+1).copied()),
            Some("delete") if words.get(1) == Some(&"from") => words.get(2).copied(),
            _ => None,
        };
        if !table.is_some_and(|t| TABLES.contains(&t)) { return Err("Invalid transaction operation or table.".into()); }
    }
    Ok(())
}

async fn apply_statements(connection: &mut sqlx::SqliteConnection, statements: Vec<SyncDatabaseStatement>) -> Result<(), String> {
    validate_statements(&statements)?;
    // RAII rolls back even if the command is cancelled, so the pool cannot retain an open transaction.
    let mut transaction = connection.begin_with("BEGIN IMMEDIATE").await.map_err(format_sync_database_error)?;
    for statement in statements {
        let mut query = sqlx::query(&statement.query);
        for value in statement.values {
            query = match value {
                JsonValue::Null => query.bind(None::<String>),
                JsonValue::String(value) => query.bind(value),
                JsonValue::Number(value) if value.is_i64() => query.bind(value.as_i64().unwrap()),
                JsonValue::Number(value) => query.bind(value.as_f64().unwrap_or_default()),
                JsonValue::Bool(value) => query.bind(value),
                other => query.bind(other.to_string()),
            };
        }
        query.execute(&mut *transaction).await.map_err(format_sync_database_error)?;
    }
    transaction.commit().await.map_err(format_sync_database_error)
}

fn format_sync_database_error(error: sqlx::Error) -> String {
    if let sqlx::Error::Database(database_error) = &error {
        if database_error.code().as_deref() == Some("5") {
            return "The local database stayed busy for 10 seconds. Close any other OshiNote window and try the sync again.".to_string();
        }
    }
    format!("Could not apply incremental sync changes: {error}")
}

#[tauri::command]
pub async fn inspect_webdav_repository(
    config: WebDavDataConfig,
) -> Result<WebDavRepositoryInspection, String> {
    let client = webdav_client(&config)?;
    let root_url = webdav_directory_url(&config)?;
    let response = client
        .request(Method::from_bytes(b"PROPFIND").unwrap(), root_url)
        .basic_auth(&config.username, Some(&config.password))
        .header("Depth", "0")
        .body("")
        .send()
        .await
        .map_err(|error| format_webdav_error(error))?;

    if !(response.status().is_success() || response.status().as_u16() == 207) {
        return Err(format!("WebDAV connection failed: {}", response.status()));
    }

    let server_date = header_value(response.headers(), DATE);
    let allow = response
        .headers()
        .get("allow")
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .to_ascii_uppercase();
    let dav = response
        .headers()
        .get("dav")
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default();

    let repository = read_text_object(&client, &config, REPOSITORY_PATH).await?;
    let reference = read_text_object(&client, &config, SYNC_REF_PATH).await?;
    let (remote_head, remote_generation) = reference
        .text
        .as_deref()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(text).ok())
        .map(|value| {
            let head = value
                .get("head")
                .and_then(|item| item.as_str())
                .map(String::from);
            let generation = value.get("generation").and_then(|item| item.as_u64());
            (head, generation)
        })
        .unwrap_or((None, None));

    Ok(WebDavRepositoryInspection {
        connected: true,
        repository_initialized: repository.exists && reference.exists,
        server_date,
        remote_updated_at: reference.last_modified.clone(),
        remote_head,
        remote_generation,
        head_etag: reference.etag.clone(),
        supports_etag: reference.etag.is_some() || !dav.is_empty(),
        supports_move: allow.contains("MOVE") || !dav.is_empty(),
    })
}

#[tauri::command]
pub async fn read_webdav_text(
    config: WebDavDataConfig,
    relative_path: String,
) -> Result<WebDavTextObject, String> {
    let client = webdav_client(&config)?;
    read_text_object(&client, &config, &relative_path).await
}

#[tauri::command]
pub async fn write_webdav_text(
    config: WebDavDataConfig,
    relative_path: String,
    text: String,
    if_match: Option<String>,
    if_none_match: bool,
) -> Result<WebDavWriteResult, String> {
    if text.len() > MAX_TEXT_OBJECT_BYTES {
        return Err("WebDAV text object is too large.".to_string());
    }
    let client = webdav_client(&config)?;
    ensure_webdav_relative_directories(&client, &config, &relative_path).await?;
    let url = webdav_relative_url(&config, &relative_path)?;
    let mut request = client
        .put(url)
        .basic_auth(&config.username, Some(&config.password))
        .header("Content-Type", "application/json")
        .body(text.clone());
    if let Some(etag) = if_match {
        let value = HeaderValue::from_str(&etag).map_err(|error| error.to_string())?;
        request = request.header(IF_MATCH, value);
    }
    if if_none_match {
        request = request.header(IF_NONE_MATCH, "*");
    }

    let response = request
        .send()
        .await
        .map_err(|error| format_webdav_error(error))?;
    if response.status() == StatusCode::PRECONDITION_FAILED {
        return Err("WEBDAV_PRECONDITION_FAILED".to_string());
    }
    if !response.status().is_success() {
        return Err(format!("WebDAV write failed: {}", response.status()));
    }

    let mut result = WebDavWriteResult {
        bytes: text.len() as u64,
        etag: header_value(response.headers(), ETAG),
        last_modified: header_value(response.headers(), LAST_MODIFIED),
        server_date: header_value(response.headers(), DATE),
    };
    if result.etag.is_none() || result.last_modified.is_none() {
        let metadata = read_text_object(&client, &config, &relative_path).await?;
        result.etag = result.etag.or(metadata.etag);
        result.last_modified = result.last_modified.or(metadata.last_modified);
        result.server_date = result.server_date.or(metadata.server_date);
    }
    Ok(result)
}

#[tauri::command]
pub async fn upload_webdav_app_data_file(
    app: tauri::AppHandle,
    config: WebDavDataConfig,
    local_relative_path: String,
    remote_relative_path: String,
    if_none_match: bool,
) -> Result<WebDavWriteResult, String> {
    let local_path = resolve_managed_app_data_path(&app, &local_relative_path)?;
    upload_verified_file(&config, &local_path, &remote_relative_path, if_none_match).await
}

async fn file_digest(path: &Path) -> Result<(u64, String), String> {
    use sha2::{Digest, Sha256};
    use tokio::io::AsyncReadExt;
    let mut file = tokio::fs::File::open(path).await.map_err(|e| e.to_string())?;
    let mut digest = Sha256::new();
    let mut bytes = 0;
    let mut buffer = vec![0u8; 128 * 1024];
    loop {
        let n = file.read(&mut buffer).await.map_err(|e| e.to_string())?;
        if n == 0 { break; }
        bytes += n as u64;
        digest.update(&buffer[..n]);
    }
    Ok((bytes, format!("{:x}", digest.finalize())))
}

async fn remote_digest(client: &Client, config: &WebDavDataConfig, url: Url, limit: u64) -> Result<Option<(u64, String)>, String> {
    use sha2::{Digest, Sha256};
    let mut response = client.get(url).basic_auth(&config.username, Some(&config.password))
        .send().await.map_err(format_webdav_error)?;
    if response.status() == StatusCode::NOT_FOUND { return Ok(None); }
    if !response.status().is_success() { return Err(format!("WebDAV verification failed: {}", response.status())); }
    let mut size = 0u64;
    let mut digest = Sha256::new();
    while let Some(chunk) = response.chunk().await.map_err(format_webdav_error)? {
        size += chunk.len() as u64;
        if size > limit { return Ok(Some((size, String::new()))); }
        digest.update(&chunk);
    }
    Ok(Some((size, format!("{:x}", digest.finalize()))))
}

// Never PUT to a published object: some WebDAV servers ignore If-None-Match
// and truncate the old file before receiving the request body.
async fn upload_verified_file(config: &WebDavDataConfig, local_path: &Path, remote_path: &str, if_none_match: bool) -> Result<WebDavWriteResult, String> {
    let expected = file_digest(local_path).await?;
    if expected.0 > 32 * 1024 * 1024 * 1024 { return Err("Upload exceeds 32 GiB limit.".into()); }
    let client = webdav_client(config)?;
    let destination = webdav_relative_url(config, remote_path)?;
    let content_addressed = remote_path.starts_with("sync/v1/objects/blobs/sha256/");
    if content_addressed && remote_path.rsplit('/').next() != Some(expected.1.as_str()) {
        return Err("Local media no longer matches its sync hash; retry sync.".into());
    }
    let existing = remote_digest(&client, config, destination.clone(), expected.0).await?;
    if existing.as_ref() == Some(&expected) {
        return Ok(WebDavWriteResult { bytes: 0, etag: None, last_modified: None, server_date: None });
    }
    if existing.is_some() && if_none_match && !content_addressed {
        return Err("WebDAV destination already exists with different content.".into());
    }
    ensure_webdav_relative_directories(&client, config, remote_path).await?;
    let staging = webdav_relative_url(config, &format!("{remote_path}.upload-{}-{}", std::process::id(), timestamp_id()))?;
    let result = async {
        // A response read deadline must not expire while a slow uplink is still
        // sending the body. The upload retains a connection and total deadline.
        let upload_client = Client::builder().connect_timeout(std::time::Duration::from_secs(15))
            .timeout(std::time::Duration::from_secs(1800)).danger_accept_invalid_certs(config.allow_invalid_cert)
            .build().map_err(format_webdav_error)?;
        let file = tokio::fs::File::open(local_path).await.map_err(|e| e.to_string())?;
        let response = upload_client.put(staging.clone()).basic_auth(&config.username, Some(&config.password))
            .header("Content-Type", "application/octet-stream").header("Content-Length", expected.0)
            .body(reqwest::Body::from(file)).send().await
            .map_err(|e| format!("WebDAV temporary upload failed ({remote_path}, {} bytes): {}", expected.0, format_webdav_error(e)))?;
        if !response.status().is_success() { return Err(format!("WebDAV temporary upload failed: {}", response.status())); }
        if remote_digest(&client, config, staging.clone(), expected.0).await?.as_ref() != Some(&expected) {
            return Err("WebDAV uploaded file failed size/SHA-256 verification; published data was not changed.".into());
        }
        let response = client.request(Method::from_bytes(b"MOVE").unwrap(), staging.clone())
            .basic_auth(&config.username, Some(&config.password)).header("Destination", destination.as_str())
            .header("Overwrite", if content_addressed || !if_none_match { "T" } else { "F" })
            .send().await.map_err(format_webdav_error)?;
        if !response.status().is_success() { return Err(format!("WebDAV publish (MOVE) failed: {}; no direct-upload fallback was used.", response.status())); }
        if remote_digest(&client, config, destination, expected.0).await?.as_ref() != Some(&expected) {
            return Err("WebDAV published file failed verification; sync commit was not advanced.".into());
        }
        Ok(WebDavWriteResult { bytes: expected.0, etag: None, last_modified: None, server_date: None })
    }.await;
    // Only our unique staging path is eligible for best-effort cleanup.
    let _ = client.delete(staging).basic_auth(&config.username, Some(&config.password)).send().await;
    result
}

#[tauri::command]
pub async fn download_webdav_app_data_file(
    app: tauri::AppHandle,
    config: WebDavDataConfig,
    remote_relative_path: String,
    local_relative_path: String,
) -> Result<String, String> {
    let root = app.path().app_data_dir().map_err(|e| e.to_string())?;
    download_into_cache(&root, config, remote_relative_path, local_relative_path).await
}

async fn download_into_cache(root: &Path, config: WebDavDataConfig, remote_relative_path: String, local_relative_path: String) -> Result<String, String> {
    if !local_relative_path.replace('\\', "/").starts_with("sync-cache/") {
        return Err("WebDAV downloads must be staged in sync-cache.".to_string());
    }
    let local_path = root.join(validate_relative_path(&local_relative_path.replace('\\', "/"))?);
    let client = webdav_client(&config)?;
    let response = client
        .get(webdav_relative_url(&config, &remote_relative_path)?)
        .basic_auth(&config.username, Some(&config.password))
        .send()
        .await
        .map_err(|error| format_webdav_error(error))?;
    if !response.status().is_success() {
        return Err(format!("WebDAV download failed: {}", response.status()));
    }
    if let Some(parent) = local_path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let incoming = local_path.with_extension(format!("incoming-{}", timestamp_id()));
    if let Err(error) = download_to_file(response, &incoming).await {
        let _ = fs::remove_file(&incoming);
        return Err(error);
    }
    let previous = local_path.with_extension(format!("before-sync-{}", timestamp_id()));
    if local_path.exists() {
        fs::rename(&local_path, &previous).map_err(|error| error.to_string())?;
    }
    if let Err(error) = fs::rename(&incoming, &local_path) {
        if previous.exists() && !local_path.exists() {
            let _ = fs::rename(&previous, &local_path);
        }
        return Err(format!("Could not activate downloaded file: {error}"));
    }
    if previous.exists() {
        let _ = fs::remove_file(previous);
    }
    Ok(local_relative_path)
}

#[tauri::command]
pub fn activate_sync_cache_file(
    app: tauri::AppHandle,
    cache_relative_path: String,
    media_relative_path: String,
) -> Result<String, String> {
    let normalized_cache = cache_relative_path.replace('\\', "/");
    let normalized_media = media_relative_path.replace('\\', "/");
    if !normalized_cache.starts_with("sync-cache/") || !normalized_media.starts_with("media/") {
        return Err("Invalid sync cache activation paths.".to_string());
    }
    let source = resolve_managed_app_data_path(&app, &normalized_cache)?;
    let destination = resolve_managed_app_data_path(&app, &normalized_media)?;
    if !source.is_file() {
        return Err("Verified sync cache file is missing.".to_string());
    }
    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let incoming = destination.with_extension(format!("incoming-{}", timestamp_id()));
    fs::copy(&source, &incoming).map_err(|error| error.to_string())?;
    let previous = destination.with_extension(format!("before-sync-{}", timestamp_id()));
    if destination.exists() {
        fs::rename(&destination, &previous).map_err(|error| error.to_string())?;
    }
    if let Err(error) = fs::rename(&incoming, &destination) {
        if previous.exists() && !destination.exists() {
            let _ = fs::rename(&previous, &destination);
        }
        return Err(format!("Could not activate verified sync media: {error}"));
    }
    if previous.exists() {
        let orphan = app
            .path()
            .app_data_dir()
            .map_err(|error| error.to_string())?
            .join("sync-cache")
            .join("orphans")
            .join(timestamp_id().to_string())
            .join(Path::new(&normalized_media));
        if let Some(parent) = orphan.parent() {
            if fs::create_dir_all(parent).is_ok() {
                let _ = fs::rename(&previous, orphan);
            }
        }
    }
    Ok(media_relative_path)
}

#[tauri::command]
pub fn inspect_sync_cache(app: tauri::AppHandle) -> Result<SyncCacheSummary, String> {
    let cache = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("sync-cache");
    directory_summary(&cache)
}

#[tauri::command]
pub fn clear_sync_cache(app: tauri::AppHandle) -> Result<SyncCacheSummary, String> {
    let cache = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("sync-cache");
    let summary = directory_summary(&cache)?;
    if cache.exists() {
        fs::remove_dir_all(&cache).map_err(|error| error.to_string())?;
    }
    fs::create_dir_all(&cache).map_err(|error| error.to_string())?;
    Ok(summary)
}

async fn read_text_object(
    client: &Client,
    config: &WebDavDataConfig,
    relative_path: &str,
) -> Result<WebDavTextObject, String> {
    let response = client
        .get(webdav_relative_url(config, relative_path)?)
        .basic_auth(&config.username, Some(&config.password))
        .send()
        .await
        .map_err(|error| format_webdav_error(error))?;
    if response.status() == StatusCode::NOT_FOUND {
        return Ok(WebDavTextObject {
            exists: false,
            text: None,
            etag: None,
            last_modified: None,
            server_date: header_value(response.headers(), DATE),
        });
    }
    if !response.status().is_success() {
        return Err(format!("WebDAV read failed: {}", response.status()));
    }
    let etag = header_value(response.headers(), ETAG);
    let last_modified = header_value(response.headers(), LAST_MODIFIED);
    let server_date = header_value(response.headers(), DATE);
    let bytes = bounded_response(response, MAX_TEXT_OBJECT_BYTES).await?;
    let text = String::from_utf8(bytes.to_vec())
        .map_err(|_| "WebDAV object is not valid UTF-8.".to_string())?;
    Ok(WebDavTextObject {
        exists: true,
        text: Some(text),
        etag,
        last_modified,
        server_date,
    })
}

fn webdav_client(config: &WebDavDataConfig) -> Result<Client, String> {
    crate::validate_test_webdav_path(&config.base_url, &config.remote_path)?;
    Client::builder()
        .connect_timeout(std::time::Duration::from_secs(15))
        .read_timeout(std::time::Duration::from_secs(60))
        .timeout(std::time::Duration::from_secs(1800))
        .danger_accept_invalid_certs(config.allow_invalid_cert)
        .build()
        .map_err(|error| error.to_string())
}

fn webdav_directory_url(config: &WebDavDataConfig) -> Result<Url, String> {
    let mut url = Url::parse(config.base_url.trim_end_matches('/'))
        .map_err(|error| format!("Invalid WebDAV URL: {error}"))?;
    append_webdav_path(&mut url, &config.remote_path)?;
    Ok(url)
}

fn webdav_relative_url(config: &WebDavDataConfig, relative_path: &str) -> Result<Url, String> {
    validate_relative_path(relative_path)?;
    let mut url = webdav_directory_url(config)?;
    append_webdav_path(&mut url, relative_path)?;
    Ok(url)
}

fn append_webdav_path(url: &mut Url, path: &str) -> Result<(), String> {
    let mut segments = url
        .path_segments_mut()
        .map_err(|_| "Invalid WebDAV URL path.".to_string())?;
    for segment in path.split('/').filter(|segment| !segment.is_empty()) {
        segments.push(segment);
    }
    Ok(())
}

async fn ensure_webdav_relative_directories(
    client: &Client,
    config: &WebDavDataConfig,
    relative_path: &str,
) -> Result<(), String> {
    validate_relative_path(relative_path)?;
    let mut current =
        Url::parse(config.base_url.trim_end_matches('/')).map_err(|error| error.to_string())?;
    let mut directories: Vec<&str> = config
        .remote_path
        .split('/')
        .filter(|segment| !segment.is_empty())
        .collect();
    let mut relative: Vec<&str> = relative_path
        .split('/')
        .filter(|segment| !segment.is_empty())
        .collect();
    if !relative.is_empty() {
        relative.pop();
    }
    directories.extend(relative);
    for segment in directories {
        append_webdav_path(&mut current, segment)?;
        let response = client
            .request(Method::from_bytes(b"MKCOL").unwrap(), current.clone())
            .basic_auth(&config.username, Some(&config.password))
            .send()
            .await
            .map_err(|error| format_webdav_error(error))?;
        if !(response.status().is_success()
            || response.status().as_u16() == 405
            || response.status().as_u16() == 301)
        {
            return Err(format!(
                "Could not create WebDAV directory: {}",
                response.status()
            ));
        }
    }
    Ok(())
}

fn resolve_managed_app_data_path(
    app: &tauri::AppHandle,
    relative_path: &str,
) -> Result<PathBuf, String> {
    let relative = validate_relative_path(relative_path)?;
    let normalized = relative.to_string_lossy().replace('\\', "/");
    if !(normalized.starts_with("media/") || normalized.starts_with("sync-cache/")
        || (normalized.starts_with("backups/") && normalized.ends_with(".oshi.zip"))) {
        return Err("Only managed media, sync-cache or backup archive paths are allowed.".to_string());
    }
    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    Ok(app_data.join(relative))
}

fn validate_relative_path(value: &str) -> Result<PathBuf, String> {
    let normalized = value.replace('\\', "/");
    let path = Path::new(&normalized);
    if normalized.is_empty()
        || path.is_absolute()
        || normalized.contains(':')
        || path.components().any(|component| {
            matches!(
                component,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            )
        })
    {
        return Err("Invalid relative path.".to_string());
    }
    Ok(path.to_path_buf())
}

fn directory_summary(path: &Path) -> Result<SyncCacheSummary, String> {
    if !path.exists() {
        return Ok(SyncCacheSummary { bytes: 0, files: 0 });
    }
    let mut bytes = 0u64;
    let mut files = 0u64;
    summarize_tree(path, &mut bytes, &mut files)?;
    Ok(SyncCacheSummary { bytes, files })
}

fn summarize_tree(path: &Path, bytes: &mut u64, files: &mut u64) -> Result<(), String> {
    for entry in fs::read_dir(path).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let metadata = entry.metadata().map_err(|error| error.to_string())?;
        if metadata.is_dir() {
            summarize_tree(&entry.path(), bytes, files)?;
        } else if metadata.is_file() {
            *bytes += metadata.len();
            *files += 1;
        }
    }
    Ok(())
}

fn header_value(headers: &HeaderMap, name: reqwest::header::HeaderName) -> Option<String> {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(String::from)
}

fn timestamp_id() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}

fn format_webdav_error(error: reqwest::Error) -> String {
    use std::error::Error;
    let kind = if error.is_timeout() { "timeout" } else if error.is_connect() { "connection" } else if error.is_body() { "body transfer" } else { "request" };
    let mut message = format!("WebDAV {kind} error: {error}");
    let mut source = error.source();
    while let Some(cause) = source {
        message.push_str(&format!("; {cause}"));
        source = cause.source();
    }
    message
}

#[cfg(test)]
mod tests {
    use super::validate_relative_path;

    #[test]
    fn accepts_managed_relative_paths() {
        assert!(validate_relative_path("sync/v1/refs/main.json").is_ok());
        assert!(validate_relative_path("media/illustrations/originals/file.png").is_ok());
    }

    #[test]
    fn rejects_paths_that_can_escape_the_managed_root() {
        assert!(validate_relative_path("../outside").is_err());
        assert!(validate_relative_path("sync/../../outside").is_err());
        assert!(validate_relative_path("C:/outside").is_err());
        assert!(validate_relative_path("").is_err());
    }
}

async fn download_to_file(mut response: reqwest::Response, path: &Path) -> Result<(), String> {
    use std::io::Write;
    const LIMIT: u64 = 32 * 1024 * 1024 * 1024;
    if response.content_length().is_some_and(|size| size > LIMIT) { return Err("Download exceeds 32 GiB limit.".into()); }
    let mut file = fs::OpenOptions::new().write(true).create_new(true).open(path).map_err(|e| e.to_string())?;
    let mut total = 0u64;
    while let Some(chunk) = response.chunk().await.map_err(|e| format_webdav_error(e))? {
        total += chunk.len() as u64;
        if total > LIMIT { return Err("Download exceeds 32 GiB limit.".into()); }
        file.write_all(&chunk).map_err(|e| e.to_string())?;
    }
    file.sync_all().map_err(|e| e.to_string())
}

pub(crate) async fn bounded_response(mut response: reqwest::Response, limit: usize) -> Result<Vec<u8>, String> {
    if response.content_length().is_some_and(|size| size > limit as u64) { return Err("Response exceeds size limit.".into()); }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
        if bytes.len().saturating_add(chunk.len()) > limit { return Err("Response exceeds size limit.".into()); }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

#[cfg(test)]
mod boundary_tests {
    use super::*;
    use std::io::{Read, Write};
    #[test]
    fn batch_failure_rolls_back_on_the_real_connection() {
        tauri::async_runtime::block_on(async {
            let mut db = sqlx::SqliteConnection::connect("sqlite::memory:").await.unwrap();
            sqlx::raw_sql("CREATE TABLE notes(id TEXT PRIMARY KEY,title TEXT); INSERT INTO notes VALUES('n','old'); CREATE TABLE note_images(id TEXT PRIMARY KEY,note_id TEXT,data_url TEXT); INSERT INTO note_images VALUES('i','n','old');").execute(&mut db).await.unwrap();
            let ops = vec![SyncDatabaseStatement {query:"UPDATE notes SET title = ? WHERE id = ?".into(),values:vec!["new".into(),"n".into()]},
              SyncDatabaseStatement {query:"DELETE FROM note_images WHERE note_id = ?".into(),values:vec!["n".into()]},
              SyncDatabaseStatement {query:"INSERT INTO stamps (id) VALUES (?)".into(),values:vec!["missing-table".into()]}];
            assert!(apply_statements(&mut db, ops).await.is_err());
            let title: String = sqlx::query_scalar("SELECT title FROM notes").fetch_one(&mut db).await.unwrap();
            let count:i64 = sqlx::query_scalar("SELECT count(*) FROM note_images").fetch_one(&mut db).await.unwrap();
            assert_eq!(title,"old"); assert_eq!(count,1);
        });
    }
    #[test]
    fn download_new_and_legacy_backups_through_real_http_and_cache_guard() {
        let root = std::env::temp_dir().join(format!("oshinote-http-{}", timestamp_id())); fs::create_dir_all(&root).unwrap();
        for remote in ["backups/oshinote-1-0.oshi.zip", "oshinote-latest-full.oshi.zip"] {
            let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap(); let address = listener.local_addr().unwrap();
            let expected = format!("/isolated/{remote}");
            let server = std::thread::spawn(move || {
                let (mut socket,_) = listener.accept().unwrap(); socket.set_read_timeout(Some(std::time::Duration::from_secs(5))).unwrap();
                let mut request=[0u8;4096]; let n=socket.read(&mut request).unwrap();
                assert!(String::from_utf8_lossy(&request[..n]).contains(&expected));
                socket.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 7\r\nConnection: close\r\n\r\nfixture").unwrap();
            });
            tauri::async_runtime::block_on(async {
                let config = WebDavDataConfig {base_url:format!("http://{address}"),username:String::new(),password:String::new(),remote_path:"isolated".into(),allow_invalid_cert:false};
                assert!(download_into_cache(&root,config.clone(),remote.into(),"backups/restore-bad.oshi.zip".into()).await.is_err());
                assert!(download_into_cache(&root,config.clone(),remote.into(),"sync-cache/../outside".into()).await.is_err());
                let local="sync-cache/restore-test.oshi.zip";
                assert_eq!(download_into_cache(&root,config,remote.into(),local.into()).await.unwrap(),local);
                assert_eq!(fs::read(root.join(local)).unwrap(),b"fixture");
            });
            server.join().unwrap();
        }
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn transaction_rejects_schema_and_multi_statement_operations() {
        for sql in ["DROP TABLE notes","UPDATE sqlite_master SET name = ?", "DELETE FROM notes; DELETE FROM oshis"] {
            assert!(validate_statements(&[SyncDatabaseStatement {query:sql.into(),values:vec![]}]).is_err());
        }
    }
}

#[cfg(test)]
mod verified_upload_tests {
    use super::*;
    use std::{collections::HashMap, io::{BufRead, BufReader, Read, Write}, sync::{Arc, Mutex, atomic::{AtomicBool, Ordering}}, net::TcpListener};

    #[test]
    fn staged_upload_repairs_corruption_skips_valid_files_and_never_publishes_truncation() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap(); listener.set_nonblocking(true).unwrap();
        let address = listener.local_addr().unwrap();
        let files = Arc::new(Mutex::new(HashMap::<String, Vec<u8>>::new()));
        let puts = Arc::new(Mutex::new(Vec::<String>::new()));
        let truncate = Arc::new(AtomicBool::new(false));
        let stop = Arc::new(AtomicBool::new(false));
        let (f,p,t,s) = (files.clone(),puts.clone(),truncate.clone(),stop.clone());
        let server = std::thread::spawn(move || {
            while !s.load(Ordering::Relaxed) {
                let (mut socket,_) = match listener.accept() { Ok(v)=>v, Err(_)=>{std::thread::sleep(std::time::Duration::from_millis(2));continue;} };
                socket.set_read_timeout(Some(std::time::Duration::from_secs(5))).unwrap();
                let mut reader=BufReader::new(socket.try_clone().unwrap()); let mut line=String::new(); reader.read_line(&mut line).unwrap();
                let parts:Vec<_>=line.split_whitespace().collect(); let method=parts[0].to_owned();let path=parts[1].to_owned();
                let mut headers=HashMap::new(); loop {let mut l=String::new();reader.read_line(&mut l).unwrap();if l=="\r\n" {break;}if let Some((k,v))=l.split_once(':'){headers.insert(k.to_lowercase(),v.trim().to_owned());}}
                let len=headers.get("content-length").and_then(|x|x.parse().ok()).unwrap_or(0);let mut body=vec![0u8;len];reader.read_exact(&mut body).unwrap();
                let mut map=f.lock().unwrap();let mut result=Vec::new();let status=match method.as_str(){
                    "GET"=>if let Some(data)=map.get(&path){result=data.clone();200}else{404},
                    "MKCOL"=>201,
                    "PUT"=>{p.lock().unwrap().push(path.clone());if t.load(Ordering::Relaxed){body.truncate(3);}map.insert(path,body);201}, // Deliberately ignores conditional headers, like the NAS.
                    "MOVE"=>{let dest=Url::parse(headers.get("destination").unwrap()).unwrap().path().to_owned();if let Some(data)=map.remove(&path){map.insert(dest,data);201}else{404}},
                    "DELETE"=>{map.remove(&path);204},_=>405,
                };drop(map);
                write!(socket,"HTTP/1.1 {status} Test\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",result.len()).unwrap();socket.write_all(&result).unwrap();
            }
        });
        let root=std::env::temp_dir().join(format!("oshinote-upload-{}",timestamp_id()));fs::create_dir_all(&root).unwrap();let local=root.join("fixture");fs::write(&local,b"complete synthetic media").unwrap();
        tauri::async_runtime::block_on(async {
            let (_,hash)=file_digest(&local).await.unwrap();let remote=format!("sync/v1/objects/blobs/sha256/{}/{hash}",&hash[..2]);let key=format!("/isolated/{remote}");
            let config=WebDavDataConfig{base_url:format!("http://{address}"),username:String::new(),password:String::new(),remote_path:"isolated".into(),allow_invalid_cert:false};
            files.lock().unwrap().insert(key.clone(),b"bad".to_vec());
            assert!(upload_verified_file(&config,&local,&remote,true).await.unwrap().bytes>0);
            assert_eq!(files.lock().unwrap().get(&key).unwrap(),b"complete synthetic media");
            let count=puts.lock().unwrap().len();assert_eq!(upload_verified_file(&config,&local,&remote,true).await.unwrap().bytes,0);assert_eq!(puts.lock().unwrap().len(),count);
            files.lock().unwrap().insert(key.clone(),b"old broken object".to_vec());truncate.store(true,Ordering::Relaxed);
            assert!(upload_verified_file(&config,&local,&remote,true).await.unwrap_err().contains("verification"));
            assert_eq!(files.lock().unwrap().get(&key).unwrap(),b"old broken object");
            assert!(puts.lock().unwrap().iter().all(|path|path.contains(".upload-")));
            assert!(!files.lock().unwrap().keys().any(|path|path.contains(".upload-")));
        });
        stop.store(true,Ordering::Relaxed);server.join().unwrap();fs::remove_dir_all(root).unwrap();
    }

    #[test]
    #[ignore = "requires explicit isolated NAS test configuration"]
    fn live_isolated_nas_upload() {
        let path=std::env::var("OSHINOTE_NAS_TEST_CONFIG").expect("isolated config path");
        let mut config_json:serde_json::Value=serde_json::from_slice(&fs::read(path).unwrap()).unwrap();
        let encrypted:Vec<u8>=serde_json::from_value(config_json["protected_password"].take()).unwrap();
        config_json["password"]=crate::credentials::unprotect_connection_secret(encrypted).unwrap().into();
        let config:WebDavDataConfig=serde_json::from_value(config_json).unwrap();
        assert!(config.remote_path.starts_with("BackUp/OshiNote-ResourceTest/diagnostic-"));
        let root=std::env::temp_dir().join(format!("oshinote-live-upload-{}",timestamp_id()));fs::create_dir_all(&root).unwrap();let local=root.join("fixture");
        fs::write(&local,(0..4_756_054).map(|n|(n%251) as u8).collect::<Vec<_>>()).unwrap();
        tauri::async_runtime::block_on(async {
            let (_,hash)=file_digest(&local).await.unwrap();let remote=format!("sync/v1/objects/blobs/sha256/{}/{hash}",&hash[..2]);
            assert_eq!(upload_verified_file(&config,&local,&remote,true).await.unwrap().bytes,4_756_054);
            assert_eq!(upload_verified_file(&config,&local,&remote,true).await.unwrap().bytes,0);
        });
        fs::remove_dir_all(root).unwrap();
    }
}
