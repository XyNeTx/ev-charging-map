// ดึงปั๊ม PTT และ Shell ที่มีที่ชาร์จจาก All the Places (CC0) ลง data/open-stations.json รันเอง ไม่อยู่ใน check หรือ CI
//   npm run import:open
// จุดจากแหล่งอื่นในไฟล์คงไว้ เพราะเป็นชุดที่ดึงครั้งเดียว
import { writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { openFileSchema } from '../src/features/stations/domain/schema.ts'
import { CHAINS, convertPlaces, placesSchema } from '../src/features/stations/infrastructure/all-the-places.ts'
import { readJson } from './read-json.ts'

const HISTORY = 'https://data.alltheplaces.xyz/runs/history.json'
const SPIDERS = ['ptt_th', 'shell'] as const satisfies (keyof typeof CHAINS)[]
/** น้อยกว่านี้เทียบกับไฟล์เดิม ถือว่าต้นทางมีปัญหา */
const MIN_SHARE = 0.8

async function get<T extends z.ZodType>(url: string, schema: T): Promise<z.output<T>> {
  const res = await fetch(url, { headers: { 'User-Agent': 'ev-charging-map/0.1' }, signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new Error(`${url} ตอบ HTTP ${res.status}`)
  return schema.parse(await res.json())
}

const [old, boundary, runs] = await Promise.all([
  readJson('data/open-stations.json', openFileSchema),
  readJson('data/thailand-boundary.json', boundarySchema),
  get(HISTORY, z.array(z.object({ run_id: z.string(), output_url: z.url().optional(), start_time: z.iso.datetime({ offset: true }) }))),
])
// รอบที่ยังเก็บไม่เสร็จไม่มี output_url
const run = runs.findLast((r) => r.output_url !== undefined)
if (!run?.output_url) throw new Error('All the Places ไม่มีชุดข้อมูล')

const base = run.output_url.replace(/output\.zip$/, 'output')
const found = (
  await Promise.all(SPIDERS.map(async (spider) => convertPlaces(await get(`${base}/${spider}.geojson`, placesSchema), spider, run.start_time, boundary.rings)))
).flat()
const before = old.stations.filter((s) => s.source === 'alltheplaces').length
if (found.length < before * MIN_SHARE) {
  console.error(`ไม่เขียนทับไฟล์เดิม: จำนวนลดลงเกิน 20% (${before} เหลือ ${found.length})`)
  process.exit(1)
}

const sources = { ...old.sources, alltheplaces: { license: 'CC0-1.0', url: 'https://www.alltheplaces.xyz', release: run.run_id } }
const rows = openFileSchema.parse({ sources, stations: [...found, ...old.stations.filter((s) => s.source !== 'alltheplaces')] }).stations
await writeFile(new URL('../data/open-stations.json', import.meta.url), `{"sources":${JSON.stringify(sources)},"stations":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`)
console.log(`All the Places ${run.run_id}: เดิม ${before} จุด ใหม่ ${found.length} จุด (${SPIDERS.map((s) => `${s} ${found.filter((f) => f.id.includes(`/${s}/`)).length}`).join(', ')}) แหล่งอื่น ${rows.length - found.length} จุด`)
