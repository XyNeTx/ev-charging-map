import type { z } from 'zod'

const DB = 'ev-charging-map'

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result))
    request.addEventListener('error', () => reject(request.error ?? new Error('IndexedDB')))
  })

export type StoredList<T> = { read: () => Promise<T[]>; put: (item: T) => Promise<void>; remove: (id: string) => Promise<void> }

/**
 * รายการใน IndexedDB สำหรับของใหญ่เกิน localStorage ทุกคำสั่งโยน error เมื่อ browser ปิดไว้หรือที่เต็ม
 * shortcut: มีได้รายการเดียวต่อเว็บ จะเพิ่มรายการที่สองต้องขึ้นเลขรุ่นของ DB
 */
export function createStoredList<T extends z.ZodType<{ id: string }>>(name: string, schema: T): StoredList<z.output<T>> {
  async function run<R>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<R>): Promise<R> {
    const opening = window.indexedDB.open(DB, 1)
    opening.addEventListener('upgradeneeded', () => opening.result.createObjectStore(name, { keyPath: 'id' }))
    const db = await done(opening)
    try {
      const transaction = db.transaction(name, mode)
      // ที่เต็มอาจรู้ตอนจบ ไม่ใช่ตอนสั่ง
      const finished = new Promise<void>((resolve, reject) => {
        transaction.addEventListener('complete', () => resolve())
        transaction.addEventListener('abort', () => reject(transaction.error ?? new Error('IndexedDB')))
      })
      const [result] = await Promise.all([done(work(transaction.objectStore(name))), finished])
      return result
    } finally {
      db.close()
    }
  }
  return {
    // อันที่เสียหรือเป็นรูปแบบเก่าข้ามไป อันอื่นยังใช้ได้
    read: async () => (await run<unknown[]>('readonly', (store) => store.getAll())).flatMap((raw) => schema.safeParse(raw).data ?? []),
    put: async (item) => {
      await run('readwrite', (store) => store.put(item))
    },
    remove: async (id) => {
      await run('readwrite', (store) => store.delete(id))
    },
  }
}
