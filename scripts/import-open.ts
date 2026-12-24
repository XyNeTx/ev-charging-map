// ดึงปั๊ม PTT และ Shell ที่มีที่ชาร์จจาก All the Places (CC0) ลง data/open-stations.json รันเอง ไม่อยู่ใน check หรือ CI
//   npm run import:open
// จุดจากแหล่งอื่นในไฟล์คงไว้ เพราะเป็นชุดที่ดึงครั้งเดียว
import { writeFile } from 'node:fs/promises'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { openFileSchema } from '../src/features/stations/domain/schema.ts'
import { CHAINS, convertPlaces } from '../src/features/stations/infrastructure/all-the-places.ts'
import { lostMany } from '../src/features/stations/infrastructure/overpass.ts'
import { latestRun } from './all-the-places.ts'
import { readJson } from './read-json.ts'

const SPIDERS = ['ptt_th', 'shell'] as const satisfies (keyof typeof CHAINS)[]

const [old, boundary, run] = await Promise.all([
  readJson('data/open-stations.json', openFileSchema),
  readJson('data/thailand-boundary.json', boundarySchema),
  latestRun(),
])
const found = (
  await Promise.all(SPIDERS.map(async (spider) => convertPlaces(await run.places(spider), spider, run.time, boundary.rings)))
).flat()
const before = old.stations.filter((s) => s.source === 'alltheplaces').length
// ดูแยกทีละเจ้า เพราะเจ้าเล็กหายทั้งเจ้าแล้วยอดรวมแทบไม่ลด
const ofChain = (list: readonly { id: string }[], spider: string) => list.filter((s) => s.id.startsWith(`alltheplaces/${spider}/`)).length
const lost = SPIDERS.flatMap((spider) => lostMany(spider, ofChain(old.stations, spider), ofChain(found, spider)) ?? [])
if (lost.length > 0) {
  console.error(`ไม่เขียนทับไฟล์เดิม: ${lost.join(', ')}`)
  process.exit(1)
}

const sources = { ...old.sources, alltheplaces: { license: 'CC0-1.0', url: 'https://www.alltheplaces.xyz', release: run.id } }
const rows = openFileSchema.parse({ sources, stations: [...found, ...old.stations.filter((s) => s.source !== 'alltheplaces')] }).stations
await writeFile(new URL('../data/open-stations.json', import.meta.url), `{"sources":${JSON.stringify(sources)},"stations":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`)
console.log(`All the Places ${run.id}: เดิม ${before} จุด ใหม่ ${found.length} จุด (${SPIDERS.map((s) => `${s} ${found.filter((f) => f.id.includes(`/${s}/`)).length}`).join(', ')}) แหล่งอื่น ${rows.length - found.length} จุด`)
