import type { ClubFile } from '../../../features/stations/domain/schema.ts'
import { readClubStations } from '../../../features/stations/infrastructure/club-db.ts'

/** ข้อมูลเปลี่ยนเฉพาะตอนรัน import ให้ CDN ตอบแทน DB */
const CACHE = 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400'
const EMPTY: ClubFile = { importedAt: null, stations: [] }

export async function GET(): Promise<Response> {
  const databaseUrl = process.env.DATABASE_URL
  // ยังไม่ได้ต่อ DB เว็บใช้จุดที่มีอยู่ได้ตามปกติ
  if (!databaseUrl) return Response.json(EMPTY, { headers: { 'Cache-Control': 'no-store' } })
  try {
    return Response.json(await readClubStations(databaseUrl), { headers: { 'Cache-Control': CACHE } })
  } catch (error) {
    // ข้อความของ error อาจมีรหัสผ่าน DB
    console.error('อ่านจุดชาร์จจาก DB ไม่ได้:', error instanceof Error ? error.name : 'ไม่ทราบสาเหตุ')
    return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
