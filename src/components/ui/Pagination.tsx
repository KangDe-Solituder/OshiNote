import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import { Button } from './Button'

export function Pagination({ page, pageSize, total, setPage, allowJump = false }: {
  allowJump?: boolean
  page: number
  pageSize: number
  total: number
  setPage: (page: number) => void
}) {
  const { t } = useI18n()
  const count = pageSize ? Math.ceil(total / pageSize) : 0
  return (
    <div className="flex h-12 shrink-0 items-center justify-center gap-3">
      {count > 1 && <>
        <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          <ChevronLeft size={15} />{t('common.previous')}
        </Button>
        <span aria-live="polite" className="text-sm tabular-nums text-text-secondary">
          {allowJump ? (
            <input
              key={page}
              type="text" inputMode="numeric" defaultValue={page}
              aria-label={t('pagination.jump')} title={t('pagination.jump')}
              className="rounded-lg border border-border-color bg-bg-secondary py-1 text-center focus:border-accent focus:outline-none"
              style={{ width: Math.max(4, String(count).length + 2) + 'ch' }}
              onFocus={event => event.currentTarget.select()}
              onBlur={event => { event.currentTarget.value = String(page) }}
              onKeyDown={event => {
                if (event.key === 'Escape') event.currentTarget.blur()
                if (event.key !== 'Enter') return
                const next = Number(event.currentTarget.value)
                if (Number.isInteger(next) && next > 0) setPage(Math.min(next, count))
                event.currentTarget.blur()
              }}
            />
          ) : page} / {count}
        </span>
        <Button variant="ghost" size="sm" disabled={page >= count} onClick={() => setPage(page + 1)}>
          {t('common.next')}<ChevronRight size={15} />
        </Button>
      </>}
    </div>
  )
}
