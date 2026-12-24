// ตรวจข้อมูลจุดชาร์จที่ใช้อยู่จริงผ่าน API ด้วยกฎเดียวกับตอนบันทึก
//   npm run validate:live
// ใช้ STATIONS_CHECK_KEY และ SITE_URL จาก .env.local หรือ GitHub Actions
import { checkSets } from '../src/features/stations/application/save-sets.ts'
import { stationSetsSchema, toPublic, mapStations } from '../src/features/stations/domain/sets.ts'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { fetchJson } from '../src/shared/http/fetch-json.ts'
import { readJson } from './read-json.ts'

const key = process.env.STATIONS_CHECK_KEY
if (!key) throw new Error('ไม่พบ STATIONS_CHECK_KEY')
const url = new URL('/api/admin/stations', process.env.SITE_URL ?? 'https://ev-charging-map-zeta.vercel.app')
const [sets, { rings }] = await Promise.all([
  fetchJson(url, stationSetsSchema, { timeoutMs: 60_000, fetcher: (input, init) => fetch(input, { ...init, headers: { Authorization: `Bearer ${key}` } }) }),
  readJson('data/thailand-boundary.json', boundarySchema),
])

const { errors, warnings } = checkSets(sets, rings, new Date())
for (const w of warnings) console.warn(`เตือน  ${w}`)
for (const e of errors) console.error(`ผิด  ${e}`)
const placed = new Set(sets.places.stations.map(([id]) => id))
const all = mapStations(toPublic(sets))
const missing = all.filter((s) => !placed.has(s.key)).length
if (missing > 0) console.warn(`เตือน  ยังไม่รู้ประเภทสถานที่ของจุดชาร์จใหม่ ${missing} จุด (npm run import:nearby)`)
console.log(`บนแผนที่ ${all.length} จุด: ผิด ${errors.length}, เตือน ${warnings.length}`)
if (errors.length > 0) process.exitCode = 1
