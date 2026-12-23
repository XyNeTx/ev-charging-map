import { z } from 'zod'
import { distanceKm, type LngLat } from '../../../shared/geo/distance.ts'
import type { OsmPlacesFile, placeKindSchema, PlacesFile } from '../domain/schema.ts'

const point = z.object({ lat: z.number(), lon: z.number() })

export const overpassPlacesSchema = z.object({
  osm3s: z.object({ timestamp_osm_base: z.iso.datetime({ offset: true }) }),
  /** มีเมื่อ query ไม่จบ ผลไม่ครบ */
  remark: z.string().optional(),
  elements: z.array(z.object({ lat: z.number().optional(), lon: z.number().optional(), center: point.optional(), tags: z.record(z.string(), z.string()).default({}) })),
})

type Element = z.infer<typeof overpassPlacesSchema>['elements'][number]
type Kind = z.infer<typeof placeKindSchema>
type Row = OsmPlacesFile['places'][number]

/** เรียงจากเจาะจงที่สุด ใช้อันแรกที่ตรง */
const KINDS: readonly (readonly [tag: string, value: string, kind: Kind])[] = [
  ['admin_level', '8', 'แขวง'],
  ['aeroway', 'aerodrome', 'สนามบิน'],
  ['railway', 'station', 'สถานีรถไฟ'],
  ['amenity', 'bus_station', 'สถานีขนส่ง'],
  ['amenity', 'hospital', 'โรงพยาบาล'],
  ['amenity', 'university', 'มหาวิทยาลัย'],
  ['shop', 'mall', 'ห้างสรรพสินค้า'],
  ['amenity', 'marketplace', 'ตลาด'],
  ['boundary', 'national_park', 'อุทยานแห่งชาติ'],
  ['leisure', 'nature_reserve', 'เขตอนุรักษ์'],
  ['waterway', 'waterfall', 'น้ำตก'],
  ['natural', 'waterfall', 'น้ำตก'],
  ['natural', 'beach', 'หาด'],
  ['natural', 'hot_spring', 'น้ำพุร้อน'],
  ['tourism', 'museum', 'พิพิธภัณฑ์'],
  ['tourism', 'zoo', 'สวนสัตว์'],
  ['tourism', 'aquarium', 'สวนสัตว์'],
  ['tourism', 'theme_park', 'สวนสนุก'],
  ['historic', 'archaeological_site', 'โบราณสถาน'],
  ['historic', 'castle', 'โบราณสถาน'],
  ['historic', 'ruins', 'โบราณสถาน'],
  ['historic', 'monument', 'อนุสาวรีย์'],
  ['tourism', 'viewpoint', 'จุดชมวิว'],
  ['tourism', 'attraction', 'สถานที่ท่องเที่ยว'],
]

function kindOf(tags: Element['tags']): Kind | null {
  if (tags['amenity'] === 'place_of_worship') return tags['religion'] === 'buddhist' ? 'วัด' : 'ศาสนสถาน'
  return KINDS.find(([tag, value]) => tags[tag] === value)?.[2] ?? null
}

/** อำเภอและจังหวัดของตำบลที่ใกล้ที่สุด เป็นค่าประมาณเมื่ออยู่ใกล้รอยต่อ */
export function nearestArea(file: PlacesFile, at: LngLat): { district: string; province: string } {
  let best = { km: Infinity, district: '', province: '' }
  for (const [, , p, , lat, lng, d] of file.places) {
    if (d === null) continue
    const km = distanceKm(at, [lng, lat])
    if (km < best.km) best = { km, district: file.districts[d] ?? '', province: file.provinces[p] ?? '' }
  }
  return { district: best.district, province: best.province }
}

const SAME_KM = 1
const MAX_NAME = 80
const round = (n: number) => Math.round(n * 1e4) / 1e4

/** ตัดจุดที่ไม่มีชื่ออ่านได้ เลิกใช้แล้ว หรือชื่อเดียวกันในระยะ 1 กม. แขวงใส่เฉพาะที่ places.json ไม่มี */
export function convertPlaces(elements: readonly Element[], file: PlacesFile): Row[] {
  const known = new Set(file.places.filter((p) => file.provinces[p[2]] === 'กรุงเทพมหานคร').map((p) => p[0]))
  const byName = new Map<string, Row[]>()
  for (const { tags, center, lat, lon } of elements) {
    const kind = kindOf(tags)
    const at = center ?? (lat !== undefined && lon !== undefined ? { lat, lon } : null)
    const name = (tags['name:th'] ?? tags['name'] ?? '').trim().replace(/\s+/g, ' ').replace(kind === 'แขวง' ? /^แขวง/ : /^$/, '')
    if (!kind || !at || !/[ก-๙a-z]/i.test(name) || name.length > MAX_NAME || tags['disused'] === 'yes' || tags['abandoned'] === 'yes') continue
    if (kind === 'แขวง' && known.has(name)) continue
    const same = byName.get(name) ?? []
    if (same.some((r) => distanceKm([r[6], r[5]], [at.lon, at.lat]) < SAME_KM)) continue
    const area = nearestArea(file, [at.lon, at.lat])
    // แขวงที่ขาดอยู่ติดเขตอื่น ตำบลใกล้สุดจึงบอกเขตไม่ได้
    byName.set(name, [...same, [name, (tags['name:en'] ?? '').trim(), kind, kind === 'แขวง' ? '' : area.district, area.province, round(at.lat), round(at.lon)]])
  }
  return [...byName.values()].flat().toSorted((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[5] - b[5]))
}
