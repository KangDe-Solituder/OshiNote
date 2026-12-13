import { createContext } from 'react'
import type { JournalDraftItem } from '../../../types'

export const ReportItems = createContext<JournalDraftItem[]>([])
