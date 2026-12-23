import type { z } from 'zod'

/** อ่านค่าที่เก็บในเครื่อง ไม่มี เสีย หรือถูก browser ปิดไว้ = null เรียกได้ใน browser เท่านั้น */
export function readStored<T extends z.ZodType>(storage: () => Pick<Storage, 'getItem'>, key: string, schema: T): z.output<T> | null {
  try {
    const text = storage().getItem(key)
    if (text === null) return null
    const raw: unknown = JSON.parse(text)
    const parsed = schema.safeParse(raw)
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** เก็บไม่ได้ (เต็มหรือถูกปิด) ให้ใช้งานต่อได้ แค่ไม่จำค่า */
export function writeStored(storage: () => Pick<Storage, 'setItem'>, key: string, value: unknown): void {
  try {
    storage().setItem(key, JSON.stringify(value))
  } catch {
    // ใช้ค่าในหน้าต่อไป
  }
}
