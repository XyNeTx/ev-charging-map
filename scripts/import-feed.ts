// ดึงจุดชาร์จจากแหล่งภายนอกใน STATION_FEED_URL ลง DB รันเอง ไม่อยู่ใน check หรือ CI
import { replaceSource } from '../src/features/stations/domain/external.ts'
import { lostMany } from '../src/features/stations/infrastructure/overpass.ts'
import { convertFeed, feedSchema } from '../src/features/stations/infrastructure/station-feed.ts'
import { fetchJson } from '../src/shared/http/fetch-json.ts'
import { openStations } from './station-store.ts'

export async function importFeed(): Promise<void> {
  const address = process.env.STATION_FEED_URL
  if (!address) throw new Error('ไม่พบ STATION_FEED_URL ใส่ใน .env.local ก่อน')
  const url = new URL(address)
  const [db, response] = await Promise.all([openStations(), fetchJson(url, feedSchema, { timeoutMs: 60_000 })])
  const found = convertFeed(response, url.origin, new Date())
  const before = db.sets.external.filter((s) => s.source === url.origin).length
  const lost = lostMany('จุดจากแหล่งภายนอก', before, found.length)
  if (lost !== null) throw new Error(`ไม่เขียนทับข้อมูลเดิม: ${lost}`)
  await db.save({ external: replaceSource(db.sets.external, url.origin, found) })
  console.log(`แหล่งภายนอก: เดิม ${before} จุด ใหม่ ${found.length} จุด (ตัดจุดที่ยังไม่เปิดหรือไม่มีพิกัด ${response.stations.length - found.length} จุด)`)
}
