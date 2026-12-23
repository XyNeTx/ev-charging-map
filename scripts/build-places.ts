// สร้าง data/places.json จากข้อมูลเปิด รันเองเมื่อต้องการอัปเดต ไม่อยู่ใน check หรือ CI
import { writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { adminCentersSchema, placesFileSchema, type PlacesFile } from '../src/features/places/domain/schema.ts'
import { distanceKm, insideRings, type LngLat } from '../src/shared/geo/distance.ts'
import { readJson } from './read-json.ts'

const COMMIT = '5c6c1085ab91656d502fe2b3295152f2f6cbee0c'
const BASE = `https://raw.githubusercontent.com/kongvut/thai-province-data/${COMMIT}/api/latest`
/** ที่ตั้งอำเภอควรอยู่ใกล้ตำบลอื่นในอำเภอ ไกลกว่านี้ถือว่าพิกัดไม่น่าเชื่อถือ */
const FAR_KM = 40

/** จังหวัดที่ชุดข้อมูลหลักไม่มีพิกัดอำเภอเมือง ใช้ Natural Earth populated places (public domain) */
const PROVINCE_FALLBACK: Record<string, LngLat> = { กรุงเทพมหานคร: [100.5147, 13.7519] }

const name = z.object({ th: z.string().trim().min(1), en: z.string().trim() })
const provinceRow = z.object({ id: z.number(), name })
const districtRow = z.object({ id: z.number(), name, province_id: z.number() })
const subdistrictRow = z.object({ id: z.number(), name, district_id: z.number(), lat: z.number().nullable(), long: z.number().nullable() })

async function download<T extends z.ZodType>(file: string, schema: T): Promise<z.output<T>> {
  const res = await fetch(`${BASE}/${file}`, { signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`)
  return schema.parse(await res.json())
}

function median(values: number[]): number {
  const s = values.toSorted((a, b) => a - b)
  return s[Math.floor(s.length / 2)] ?? Number.NaN
}
const middle = (points: LngLat[]): LngLat => [median(points.map((p) => p[0])), median(points.map((p) => p[1]))]
const round = (n: number) => Math.round(n * 1e4) / 1e4

const [provinces, rawDistricts, rawSubdistricts, boundary, centers] = await Promise.all([
  download('province.json', z.array(provinceRow)),
  download('district.json', z.array(districtRow)),
  download('sub_district.json', z.array(subdistrictRow)),
  readJson('data/thailand-boundary.json', boundarySchema),
  readJson('data/admin-centers.json', adminCentersSchema),
])

const centerOf = new Map(centers.subdistricts.map(([id, lat, long]) => [id, { lat, long }]))
/** ชุดหลักมีแถวของเทศบาลปนมา ไม่ใช่อำเภอจริง */
const districts = rawDistricts.filter((d) => !d.name.th.startsWith('ท้องถิ่น'))
const subdistricts = rawSubdistricts.map((s) => ({ ...s, ...centerOf.get(s.id) }))

const missing: string[] = []
const noCoords: string[] = []
const outside: string[] = []
const moved: string[] = []
const places: PlacesFile['places'] = []
const taken = new Set<string>()

function add(th: string, en: string, province: number, level: 'province' | 'district' | 'subdistrict', at: LngLat, district: number | null = null) {
  const key = `${th}/${province}/${district ?? ''}`
  if (taken.has(key)) return
  taken.add(key)
  places.push([th, en, province, level, round(at[1]), round(at[0]), district])
}

const provinceIndex = new Map(provinces.map((p, i) => [p.id, i]))
const located = new Map<number, { th: string; en: string; at: LngLat }[]>()
for (const s of subdistricts) {
  if (s.lat === null || s.long === null) {
    missing.push(s.name.th)
    continue
  }
  const at: LngLat = [s.long, s.lat]
  // เส้นเขตประเทศแบบย่อไม่ครอบคลุมเกาะเล็ก พิกัดทางการจึงไม่ต้องผ่านข้อนี้
  if (!centerOf.has(s.id) && !insideRings(at, boundary.rings)) {
    outside.push(s.name.th)
    continue
  }
  located.set(s.district_id, [...(located.get(s.district_id) ?? []), { ...s.name, at }])
}

const districtAt = new Map<number, LngLat>(centers.districts.map(([id, lat, lng]) => [id, [lng, lat]]))
for (const d of districts) {
  if (districtAt.has(d.id)) continue
  const list = located.get(d.id)
  if (!list) {
    noCoords.push(d.name.th)
    continue
  }
  const center = middle(list.map((s) => s.at))
  const seat = list.find((s) => s.th === d.name.th || s.th === 'ในเมือง')
  if (seat && distanceKm(seat.at, center) > FAR_KM) moved.push(d.name.th)
  districtAt.set(d.id, seat && distanceKm(seat.at, center) <= FAR_KM ? seat.at : center)
}

const isCapital = (district: string, province: string) => district === `เมือง${province}` || district === province
for (const [i, p] of provinces.entries()) {
  const own = districts.filter((d) => d.province_id === p.id)
  const capital = own.find((d) => isCapital(d.name.th, p.name.th))
  const all = own.map((d) => districtAt.get(d.id)).filter((x) => x !== undefined)
  const at = PROVINCE_FALLBACK[p.name.th] ?? (capital && districtAt.get(capital.id)) ?? (all.length > 0 ? middle(all) : undefined)
  if (!at) throw new Error(`ไม่มีพิกัดจังหวัด ${p.name.th}`)
  if (!capital || !districtAt.has(capital.id)) console.warn(`จังหวัด ${p.name.th}: ไม่มีพิกัดอำเภอเมือง ใช้ค่าสำรอง`)
  add(p.name.th, p.name.en, i, 'province', at)
}
for (const d of districts) {
  const i = provinceIndex.get(d.province_id)
  const at = districtAt.get(d.id)
  const province = i === undefined ? undefined : provinces[i]
  if (i === undefined || !province) throw new Error(`อำเภอ ${d.name.th} ไม่มีจังหวัด`)
  if (at && !isCapital(d.name.th, province.name.th)) add(d.name.th, d.name.en, i, 'district', at)
}
for (const [at, d] of districts.entries()) {
  const i = provinceIndex.get(d.province_id)
  // ตำบลชื่อเดียวกับอำเภอของตัวเองคือที่เดียวกัน
  if (i !== undefined) for (const s of located.get(d.id) ?? []) if (s.th !== d.name.th) add(s.th, s.en, i, 'subdistrict', s.at, at)
}

const file = placesFileSchema.parse({ source: `https://github.com/kongvut/thai-province-data (MIT), ${centers.source} (${centers.license})`, commit: COMMIT, provinces: provinces.map((p) => p.name.th), districts: districts.map((d) => d.name.th), places })
const { places: rows, ...head } = file
const body = `${JSON.stringify(head).slice(0, -1)},"places":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`
await writeFile(new URL('../data/places.json', import.meta.url), body)

console.log(`เขียน ${rows.length} ชื่อ (${Math.round(body.length / 1024)} พันตัวอักษร)`)
console.log(`ตำบลไม่มีพิกัด ${missing.length}: ${missing.join(', ')}`)
console.log(`อำเภอไม่มีพิกัด ${noCoords.length}: ${noCoords.join(', ')}`)
console.log(`อำเภอที่ใช้จุดกลางแทนตำบลชื่อเดียวกัน ${moved.length}: ${moved.join(', ')}`)
console.log(`ตัดพิกัดนอกประเทศไทย ${outside.length}: ${outside.slice(0, 20).join(', ')}`)
