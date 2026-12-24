import { z } from 'zod'
import type { Charger, OsmStation } from '../domain/schema.ts'

const point = { lat: z.number(), lon: z.number() }
const elementSchema = z.object({
  type: z.enum(['node', 'way', 'relation']),
  id: z.number(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object(point).optional(),
  timestamp: z.string().optional(),
  tags: z.record(z.string(), z.string()).default({}),
})

export const overpassSchema = z.object({
  osm3s: z.object({ timestamp_osm_base: z.string() }).optional(),
  /** Overpass ตอบ 200 แต่ใส่ข้อผิดพลาดไว้ตรงนี้เมื่อ query ไม่จบ */
  remark: z.string().optional(),
  elements: z.array(elementSchema),
})

export type Overpass = z.infer<typeof overpassSchema>
type Tags = Record<string, string>
type Kind = Pick<Charger, 'type' | 'connector'>

const SOCKETS: Record<string, Kind> = {
  type2_combo: { type: 'DC', connector: 'CCS2' },
  chademo: { type: 'DC', connector: 'CHAdeMO' },
  gb_dc: { type: 'DC', connector: 'GBT' },
  type1_combo: { type: 'DC', connector: 'other' },
  type2: { type: 'AC', connector: 'Type2' },
  type2_cable: { type: 'AC', connector: 'Type2' },
  gb_ac: { type: 'AC', connector: 'GBT' },
  type1: { type: 'AC', connector: 'other' },
  schuko: { type: 'AC', connector: 'other' },
}

const ACCESS: Record<string, OsmStation['access']> = { yes: 'public', permissive: 'public', customers: 'customer', private: 'restricted', no: 'restricted' }

/** รับเฉพาะ "50 kW" หรือ "22000 W" ค่าเดียว อย่างอื่นถือว่าไม่รู้ */
export function parseKw(value: string | undefined): number | null {
  const m = /^(\d+(?:\.\d+)?)\s*(kW|W)$/i.exec(value?.trim() ?? '')
  if (!m?.[1] || !m[2]) return null
  const kw = m[2].toLowerCase() === 'w' ? Number(m[1]) / 1000 : Number(m[1])
  return kw > 0 && kw <= 1000 ? kw : null
}

/** มากกว่านี้มักเป็นกำลัง (kW) ที่ใส่ผิดช่อง เช่น socket:type2_combo=150 */
const MAX_HEADS = 20

export type Issue = { osmId: string; tag: string; value: string }

function readChargers(tags: Tags, issue: (tag: string, value: string) => void): Charger[] {
  const chargers: Charger[] = []
  for (const [tag, value] of Object.entries(tags)) {
    const socket = /^socket:([^:]+)$/.exec(tag)?.[1]
    if (!socket || value === 'no' || value === '0') continue
    const kind = SOCKETS[socket]
    if (!kind) {
      issue(tag, value)
      continue
    }
    const count = /^[1-9]\d?$/.test(value) && Number(value) <= MAX_HEADS ? Number(value) : null
    if (count === null && value !== 'yes') issue(tag, value)
    const output = tags[`${tag}:output`]
    const kw = parseKw(output)
    if (kw === null && output !== undefined) issue(`${tag}:output`, output)
    chargers.push({ ...kind, kw, count })
  }
  return chargers
}

const isGone = (tags: Tags) => tags['disused'] === 'yes' || tags['abandoned'] === 'yes' || 'disused:amenity' in tags || 'abandoned:amenity' in tags
const clean = (...values: (string | undefined)[]) => values.map((v) => v?.trim()).find((v) => v) ?? null
const isoOrNull = (value: string | undefined) => (z.iso.datetime({ offset: true }).safeParse(value).success ? (value ?? null) : null)

/** แปลงคำตอบ Overpass เป็นข้อมูลของเรา ค่าที่อ่านไม่ออกเป็น null และรายงานใน issues */
export function convertOverpass(data: Overpass, rejected: ReadonlySet<string>): { stations: OsmStation[]; issues: Issue[]; skipped: number } {
  const stations = new Map<string, OsmStation>()
  const issues: Issue[] = []
  let skipped = 0
  for (const e of data.elements) {
    const osmId = `${e.type}/${e.id}`
    const { tags } = e
    const at = e.center ?? (e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lon: e.lon } : null)
    if (tags['amenity'] !== 'charging_station' || !at || tags['motorcar'] === 'no' || isGone(tags) || rejected.has(osmId)) {
      skipped++
      continue
    }
    const access = tags['access']
    if (access !== undefined && ACCESS[access] === undefined) issues.push({ osmId, tag: 'access', value: access })
    stations.set(osmId, {
      osmId,
      name: clean(tags['name:th'], tags['name']),
      operator: clean(tags['operator'], tags['network'], tags['brand']),
      lat: at.lat,
      lng: at.lon,
      access: (access === undefined ? null : ACCESS[access]) ?? null,
      chargers: readChargers(tags, (tag, value) => issues.push({ osmId, tag, value })),
      openHours: clean(tags['opening_hours']),
      osmEditedAt: isoOrNull(e.timestamp),
    })
  }
  return { stations: [...stations.values()].toSorted((a, b) => (a.osmId < b.osmId ? -1 : 1)), issues, skipped }
}

const MIN_SHARE = 0.8
/** จำนวนหายไปมากผิดปกติ ถือว่าต้นทางมีปัญหา */
export const lostMany = (what: string, before: number, after: number) => (after < before * MIN_SHARE ? `${what}ลดลงเกิน 20% (${before} เหลือ ${after})` : null)

type Counted = readonly Pick<OsmStation, 'chargers'>[]
const known = (stations: Counted) => stations.filter((s) => s.chargers.length > 0).length

/** เหตุผลที่ห้ามเขียนทับไฟล์เดิม หรือ null ถ้าเขียนได้ */
export function refuseImport(data: Overpass, before: Counted, after: Counted): string | null {
  if (data.remark !== undefined) return `Overpass ตอบไม่ครบ: ${data.remark}`
  if (after.length === 0) return 'ไม่มีจุดชาร์จในผลลัพธ์'
  return lostMany('จุดชาร์จ', before.length, after.length) ?? lostMany('จุดที่รู้ชนิดหัว', known(before), known(after))
}
