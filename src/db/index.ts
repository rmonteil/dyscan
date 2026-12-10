import Dexie, { type EntityTable } from 'dexie'
import type { PageLayout } from '@/ocr/layout'
import type { PageOrigin } from '@/stores/batch'

export type StoredPageStatus = 'pending' | 'done' | 'error'

export interface StoredDocument {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  pageCount: number
  /** Lower-case text of every page, for search. */
  searchText: string
}

export interface StoredPage {
  id: string
  documentId: string
  position: number
  image: Blob
  width: number
  height: number
  origin: PageOrigin
  status: StoredPageStatus
  layout: PageLayout | null
  revision: number
}

export interface StoredSource {
  id: string
  documentId: string
  file: Blob
}

/** Everything stays in the browser's IndexedDB, on the user's device. */
export class DyscanDatabase extends Dexie {
  documents!: EntityTable<StoredDocument, 'id'>
  pages!: EntityTable<StoredPage, 'id'>
  sources!: EntityTable<StoredSource, 'id'>

  constructor(name = 'dyscan') {
    super(name)
    this.version(1).stores({
      documents: 'id, updatedAt',
      pages: 'id, documentId, [documentId+position]',
      sources: 'id, documentId',
    })
  }
}

let database: DyscanDatabase | null = null

export function db(): DyscanDatabase {
  database ??= new DyscanDatabase()
  return database
}

/** Uses another database (tests only). */
export function setDatabase(next: DyscanDatabase): void {
  database = next
}
