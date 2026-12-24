// ดึงจุดชาร์จจาก ClubCharge ลง DB รันเอง ไม่อยู่ใน check หรือ CI และไม่เขียนลงไฟล์ใน repo
//   npm run import:clubcharge
// อ่าน DATABASE_URL จาก .env.local
import { convertClub, clubResponseSchema } from '../src/features/stations/infrastructure/clubcharge.ts'
import { countClubStations, replaceClubStations } from '../src/features/stations/infrastructure/club-db.ts'
import { lostMany } from '../src/features/stations/infrastructure/overpass.ts'
import { fetchJson } from '../src/shared/http/fetch-json.ts'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('ไม่พบ DATABASE_URL ใส่ใน .env.local ก่อน')
  process.exit(1)
}

const response = await fetchJson(new URL('https://clubcharge.net/wp-json/ev-system/all-data'), clubResponseSchema, { timeoutMs: 60_000 })
const found = convertClub(response)
const before = await countClubStations(databaseUrl)
const lost = lostMany('ClubCharge', before, found.length)
if (lost !== null) {
  console.error(`ไม่เขียนทับข้อมูลเดิม: ${lost}`)
  process.exit(1)
}
await replaceClubStations(databaseUrl, found)
console.log(`ClubCharge: เดิม ${before} จุด ใหม่ ${found.length} จุด (ตัดจุดที่ยังไม่เปิดหรือไม่มีพิกัด ${response.stations.length - found.length} จุด)`)
