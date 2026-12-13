import { expect, it, vi } from 'vitest'
import { useArchiveStore } from './archiveStore'

const fetchArchivesByOshi = vi.hoisted(() => vi.fn())
vi.mock('../features/oshis/archiveService', () => ({ fetchArchivesByOshi }))

it('keeps the selected oshi archives when a previous request arrives late', async () => {
  let finish!: (rows: unknown[]) => void
  const older = new Promise(resolve => { finish = resolve })
  fetchArchivesByOshi.mockReturnValueOnce(older).mockResolvedValueOnce([{ id: 'new' }])
  const { fetchByOshi } = useArchiveStore.getState()
  const pending = fetchByOshi('first')
  await fetchByOshi('second')
  finish([{ id: 'old' }])
  await pending
  expect(useArchiveStore.getState()).toMatchObject({ archives: [{ id: 'new' }], activeArchiveId: 'new', loading: false })
})
