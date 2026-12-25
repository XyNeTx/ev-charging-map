import { z } from 'zod'
import { lat, lng, text } from '../../../shared/schema-fields.ts'
import { sameVenue, type Spot } from './merge.ts'
import { chargerSchema, externalStationSchema, type ExternalStation } from './schema.ts'
import type { StationSets } from './sets.ts'

/** เว็บที่ห้ามคัดลอกรายชื่อสถานที่ไปใช้ */
const FORBIDDEN = /(^|\.)(maps\.apple\.com|plugshare\.com)$/i
/** Google Maps รับเฉพาะหมุดที่เจ้าของเว็บส่งมาเอง (docs/ev-station-external.md) โค้ดแยกไม่ได้ว่าใครส่ง */
const allowed = (url: string) => !FORBIDDEN.test(new URL(url).hostname)

/** หนึ่งจุดที่ส่งเข้ามา ช่องที่ไม่รู้ให้เว้น ไม่ใส่ id = จุดใหม่ */
export const externalInputSchema = z.strictObject({
  id: externalStationSchema.shape.id.optional(),
  name: text,
  lat,
  lng,
  source: externalStationSchema.shape.source.refine(allowed, 'ห้ามใช้ข้อมูลจาก Apple Maps หรือ PlugShare'),
  operator: text.nullable().default(null),
  chargers: z.array(chargerSchema.extend({ connector: chargerSchema.shape.connector.default(null), kw: chargerSchema.shape.kw.default(null), count: chargerSchema.shape.count.default(null) })).default([]),
  openHours: text.nullable().default(null),
})
export type ExternalInput = z.output<typeof externalInputSchema>

export type ExternalResult = {
  added: string[]
  updated: string[]
  unchanged: string[]
  /** ไม่เก็บ เพราะมีจุดนี้อยู่แล้ว existing = id ของจุดเดิม */
  duplicates: { name: string; existing: string }[]
  /** id ที่ส่งมาไม่มีอยู่ */
  unknown: string[]
}

type Known = Spot & { id: string }

/** ทุกจุดที่รู้จักแล้ว รวมจุดที่ปิดหรือตัดทิ้ง เพื่อไม่ให้โผล่กลับมา */
const knownSpots = ({ checked, candidates, osm, open, external }: Pick<StationSets, 'checked' | 'candidates' | 'osm' | 'open' | 'external'>): Known[] => [
  ...checked,
  ...candidates.filter((c) => c.status === 'rejected'),
  ...open.stations,
  ...osm.stations.map((o) => ({ ...o, id: o.osmId })),
  ...external,
]

const newId = (s: ExternalInput) => `ext/${s.lat},${s.lng}/${s.operator?.replace(/\s+/g, '') ?? '-'}`

const content = ({ name, operator, lat: y, lng: x, chargers, openHours, source }: Omit<ExternalStation, 'id' | 'updatedAt'>) => JSON.stringify([name, operator, y, x, chargers.map((c) => [c.type, c.connector, c.kw, c.cabinetKw, c.count]), openHours, source])

/** เพิ่มและแก้เท่านั้น จุดที่ไม่ได้ส่งมาคงเดิม ส่งซ้ำได้ผลเดิม */
export function addExternal(sets: StationSets, inputs: readonly ExternalInput[], now: Date): { external: ExternalStation[]; result: ExternalResult } {
  const external = new Map(sets.external.map((s) => [s.id, s]))
  const known = knownSpots(sets)
  const result: ExternalResult = { added: [], updated: [], unchanged: [], duplicates: [], unknown: [] }
  const seen = new Set<string>()
  for (const { id: given, ...input } of inputs) {
    const id = given ?? newId(input)
    const old = external.get(id)
    if (given !== undefined && !old) {
      result.unknown.push(given)
      continue
    }
    const twin = seen.has(id) ? id : old ? undefined : known.find((k) => sameVenue(k, input))?.id
    if (twin !== undefined) {
      result.duplicates.push({ name: input.name, existing: twin })
      continue
    }
    seen.add(id)
    if (old && content(old) === content(input)) {
      result.unchanged.push(id)
      continue
    }
    const station = { ...input, id, updatedAt: now.toISOString() }
    external.set(id, station)
    if (!old) known.push(station)
    result[old ? 'updated' : 'added'].push(id)
  }
  return { external: [...external.values()], result }
}

/** แทนที่จุดเดิมจากแหล่งที่ดึงทั้งชุด คงจุดที่มีคนแก้ด้วยหลักฐานอื่น (source ไม่ใช่ของแหล่งนั้น) และไม่เพิ่มจุดที่ช่องทางอื่นใส่ไว้แล้ว */
export function replaceSource(external: readonly ExternalStation[], source: string, found: readonly ExternalStation[]): ExternalStation[] {
  const kept = external.filter((s) => s.source !== source)
  return [...kept, ...found.filter((f) => !kept.some((k) => k.id === f.id || (k.id.startsWith('ext/') && sameVenue(k, f))))]
}
