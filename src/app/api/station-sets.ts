import { createHash, timingSafeEqual } from 'node:crypto'
import type { StationSets, StationStore } from '../../features/stations/domain/sets.ts'
import { createStationDb } from '../../features/stations/infrastructure/station-db.ts'

const NO_STORE = { 'Cache-Control': 'no-store' }

export const reply = (body: unknown, status: number) => Response.json(body, { status, headers: NO_STORE })

const digest = (text: string) => createHash('sha256').update(text).digest()

/** ไม่ตั้ง key ใน env = ปิด */
export const authorized = (request: Request, key: string | undefined) => Boolean(key) && timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(`Bearer ${key}`))

export function openStore(): StationStore {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error('ไม่พบ DATABASE_URL')
  return createStationDb(databaseUrl)
}

export function unavailable(error: unknown): Response {
  // ข้อความของ error อาจมีรหัสผ่าน DB
  console.error('ใช้ DB จุดชาร์จไม่ได้:', error instanceof Error ? error.name : 'ไม่ทราบสาเหตุ')
  return reply({ error: 'unavailable' }, 503)
}

/** อ่านจาก DB แล้วตอบเป็น JSON พลาดตอบ 503 ที่ไม่ถูกเก็บใน cache */
export async function respondWithSets(pick: (sets: StationSets) => unknown, headers: Record<string, string> = NO_STORE): Promise<Response> {
  try {
    const { sets } = await openStore().read()
    return Response.json(pick(sets), { headers })
  } catch (error) {
    return unavailable(error)
  }
}
