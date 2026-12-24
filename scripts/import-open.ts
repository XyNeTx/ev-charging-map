// ดึงปั๊ม PTT และ Shell ที่มีที่ชาร์จจาก All the Places (CC0) ลง DB รันเอง ไม่อยู่ใน check หรือ CI
// จุดจากแหล่งอื่นในชุดเดิมคงไว้ เพราะเป็นชุดที่ดึงครั้งเดียว
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { openFileSchema } from '../src/features/stations/domain/schema.ts'
import { CHAINS, convertPlaces } from '../src/features/stations/infrastructure/all-the-places.ts'
import { lostMany } from '../src/features/stations/infrastructure/overpass.ts'
import { latestRun } from './all-the-places.ts'
import { readJson } from './read-json.ts'
import { openStations } from './station-store.ts'

const SPIDERS = ['ptt_th', 'shell'] as const satisfies (keyof typeof CHAINS)[]

// ดูแยกทีละเจ้า เพราะเจ้าเล็กหายทั้งเจ้าแล้วยอดรวมแทบไม่ลด
const ofChain = (list: readonly { id: string }[], spider: string) => list.filter((s) => s.id.startsWith(`alltheplaces/${spider}/`)).length

export async function importOpen(): Promise<void> {
  const [db, boundary, run] = await Promise.all([
    openStations(),
    readJson('data/thailand-boundary.json', boundarySchema),
    latestRun(),
  ])
  const old = db.sets.open
  const found = (
    await Promise.all(SPIDERS.map(async (spider) => convertPlaces(await run.places(spider), spider, run.time, boundary.rings)))
  ).flat()
  const before = old.stations.filter((s) => s.source === 'alltheplaces').length
  const lost = SPIDERS.flatMap((spider) => lostMany(spider, ofChain(old.stations, spider), ofChain(found, spider)) ?? [])
  if (lost.length > 0) throw new Error(`ไม่เขียนทับข้อมูลเดิม: ${lost.join(', ')}`)

  const sources = { ...old.sources, alltheplaces: { license: 'CC0-1.0', url: 'https://www.alltheplaces.xyz', release: run.id } }
  const open = openFileSchema.parse({ sources, stations: [...found, ...old.stations.filter((s) => s.source !== 'alltheplaces')] })
  await db.save({ open })
  console.log(`All the Places ${run.id}: เดิม ${before} จุด ใหม่ ${found.length} จุด (${SPIDERS.map((s) => `${s} ${found.filter((f) => f.id.includes(`/${s}/`)).length}`).join(', ')}) แหล่งอื่น ${open.stations.length - found.length} จุด`)
}
