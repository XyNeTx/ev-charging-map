import { readFile } from 'node:fs/promises'
import { z } from 'zod'

/** อ่าน JSON แล้วตรวจ schema ก่อนคืนค่า โยน error ที่บอกไฟล์และตำแหน่ง */
export async function readJson<T extends z.ZodType>(path: string, schema: T): Promise<z.output<T>> {
  const raw: unknown = JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), 'utf8'))
  const result = schema.safeParse(raw)
  if (!result.success) throw new Error(`${path} ไม่ผ่าน schema\n${z.prettifyError(result.error)}`)
  return result.data
}
