import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '../../../i18n/useI18n'
import { Button } from '../../ui/Button'

export function NotePagination({ page, pageSize, total, setPage }: {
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
        <span aria-live="polite" className="text-sm tabular-nums text-text-secondary">{page} / {count}</span>
        <Button variant="ghost" size="sm" disabled={page >= count} onClick={() => setPage(page + 1)}>
          {t('common.next')}<ChevronRight size={15} />
        </Button>
      </>}
    </div>
  )
}
