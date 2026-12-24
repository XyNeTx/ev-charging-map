import { z } from 'zod'
import { placesSchema } from '../src/features/stations/infrastructure/all-the-places.ts'

const HISTORY = 'https://data.alltheplaces.xyz/runs/history.json'

export async function get<T extends z.ZodType>(url: string, schema: T): Promise<z.output<T>> {
  const res = await fetch(url, { headers: { 'User-Agent': 'ev-charging-map/0.1' }, signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new Error(`${url} ตอบ HTTP ${res.status}`)
  return schema.parse(await res.json())
}

/** รอบล่าสุดที่เก็บเสร็จแล้วของ All the Places (CC0) */
export async function latestRun() {
  const runs = await get(HISTORY, z.array(z.object({ run_id: z.string(), output_url: z.url().optional(), start_time: z.iso.datetime({ offset: true }) })))
  // รอบที่ยังเก็บไม่เสร็จไม่มี output_url
  const run = runs.findLast((r) => r.output_url !== undefined)
  if (!run?.output_url) throw new Error('All the Places ไม่มีชุดข้อมูล')
  const base = run.output_url.replace(/output\.zip$/, 'output')
  return { id: run.run_id, time: run.start_time, places: (spider: string) => get(`${base}/${spider}.geojson`, placesSchema) }
}
