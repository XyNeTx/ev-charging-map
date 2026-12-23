import type { PlacesFile } from '../../stations/domain/schema.ts'
import type { LngLat } from '../../../shared/geo/distance.ts'

export type Place = {
  name: string
  /** คำขยายใต้ชื่อ มีจังหวัดเสมอ เพื่อแยกชื่อซ้ำ */
  detail: string
  at: LngLat
}

type Entry = { place: Place; keys: readonly string[]; full: string; rank: number }
export type PlaceIndex = readonly Entry[]

const RANK = { province: 0, district: 1, subdistrict: 2 } as const
const LABEL = { province: ['ตัวเมือง', 'ตัวเมือง'], district: ['อำเภอ', 'เขต'], subdistrict: ['ตำบล', 'แขวง'] } as const
const BANGKOK = 'กรุงเทพมหานคร'

/** ชื่อที่คนเรียก → ชื่อในข้อมูล เขียนหลัง normalize แล้ว */
const ALIASES: Record<string, string> = {
  กทม: 'กรุงเทพ',
  bkk: 'กรุงเทพ',
  โคราช: 'นครราชสีมา',
  korat: 'นครราชสีมา',
  แปดริ้ว: 'ฉะเชิงเทรา',
  เมืองคอน: 'นครศรีธรรมราช',
  อยุธยา: 'พระนครศรีอยุธยา',
}

const squash = (text: string) => text.normalize('NFC').toLowerCase().replace(/[\s.\-_ฯ]/gu, '')

/** คำที่ใช้ค้น: ตามที่พิมพ์ และแบบตัดคำนำหน้า เพราะบางชื่อขึ้นต้นด้วยคำนำหน้าจริง เช่น อำเภอเมืองปาน */
function queries(text: string): string[] {
  const short = text.trim().replace(/^[อจต]\.\s*/u, '')
  const key = squash(short)
  const alias = ALIASES[key]
  if (alias) return [alias]
  return [...new Set([key, key.replace(/^(อำเภอ|จังหวัด|ตำบล|เขต|แขวง|เมือง)(?=.{2})/u, '')])].filter((k) => k !== '')
}

export function buildIndex(file: PlacesFile): PlaceIndex {
  return file.places.map(([name, nameEn, p, level, lat, lng]) => {
    const province = file.provinces[p] ?? ''
    const inBangkok = province === BANGKOK
    const shown = name === BANGKOK ? 'กรุงเทพ' : name
    const label = LABEL[level][inBangkok ? 1 : 0]
    return {
      place: { name: shown, detail: level === 'province' ? `${label}${shown}` : `${label} จังหวัด${province}`, at: [lng, lat] },
      keys: [squash(name), squash(nameEn)].filter((k) => k !== ''),
      full: squash(name) + squash(province),
      rank: RANK[level],
    }
  })
}

const NO_MATCH = 9

function matchLevel({ keys, full }: Entry, q: string): number {
  if (keys.includes(q)) return 0
  if (keys.some((k) => k.startsWith(q)) || (q.length > 3 && full.startsWith(q))) return 1
  return q.length > 1 && keys.some((k) => k.includes(q)) ? 2 : NO_MATCH
}

/** ตรงทั้งคำ → ขึ้นต้น → มีคำนั้น แล้วจึงจังหวัด → อำเภอ → ตำบล และชื่อสั้นก่อน */
export function searchPlaces(index: PlaceIndex, text: string, limit = 12): Place[] {
  const qs = queries(text)
  if (qs.length === 0) return []
  const hits: { entry: Entry; score: number }[] = []
  for (const entry of index) {
    const match = Math.min(...qs.map((q) => matchLevel(entry, q)))
    if (match < NO_MATCH) hits.push({ entry, score: match * 3 + entry.rank })
  }
  return hits
    .toSorted((a, b) => a.score - b.score || a.entry.place.name.length - b.entry.place.name.length || a.entry.place.detail.localeCompare(b.entry.place.detail, 'th'))
    .slice(0, limit)
    .map((h) => h.entry.place)
}

export const placeLabel = ({ name, detail }: Place) => `${name} ${detail}`

/** ชื่อที่ตรงทั้งคำ มีมากกว่า 1 เมื่อชื่อซ้ำ พิมพ์แบบ placeLabel จะได้ที่เดียว */
export function exactPlaces(index: PlaceIndex, text: string): Place[] {
  const full = index.filter((e) => squash(placeLabel(e.place)) === squash(text))
  const qs = queries(text)
  return (full.length > 0 ? full : index.filter((e) => qs.some((q) => e.keys.includes(q) || squash(e.place.name) === q))).map((e) => e.place)
}
