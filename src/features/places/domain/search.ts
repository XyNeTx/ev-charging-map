import { distanceKm } from '../../../shared/geo/distance.ts'
import { areaName, roughArea } from './area.ts'
import type { OsmPlacesFile, Place, PlacesFile } from './schema.ts'

type Entry = { place: Place; keys: readonly string[]; full: string; rank: number }
export type PlaceIndex = readonly Entry[]

const RANK = { province: 0, district: 1, subdistrict: 2, landmark: 3 } as const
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

/** ข้อมูลใช้ "ท่าอากาศยาน" แต่คนพิมพ์ "สนามบิน" */
const squash = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s.\-_ฯ]/gu, '')
    .replace(/ท่าอากาศยาน(นานาชาติ)?/u, 'สนามบิน')

/** คำที่ใช้ค้น: ตามที่พิมพ์ และแบบตัดคำนำหน้า เพราะบางชื่อขึ้นต้นด้วยคำนำหน้าจริง เช่น อำเภอเมืองปาน */
function queries(text: string): string[] {
  const short = text.trim().replace(/^[อจต]\.\s*/u, '')
  const key = squash(short)
  const alias = ALIASES[key]
  if (alias) return [alias]
  return [...new Set([key, key.replace(/^(อำเภอ|จังหวัด|ตำบล|เขต|แขวง|เมือง)(?=.{2})/u, '')])].filter((k) => k !== '')
}

const searchKeys = (...names: string[]) => names.map(squash).filter((k) => k !== '')

export function buildIndex(file: PlacesFile): PlaceIndex {
  return file.places.map(([name, nameEn, p, level, lat, lng, d]) => {
    const province = file.provinces[p] ?? ''
    const inBangkok = province === BANGKOK
    const shown = name === BANGKOK ? 'กรุงเทพ' : name
    const detail = {
      province: `ตัวเมือง${shown}`,
      district: `${inBangkok ? 'เขต' : 'อำเภอ'} ${areaName('', province)}`,
      subdistrict: `${inBangkok ? 'แขวง' : 'ตำบล'} ${areaName((d === null ? undefined : file.districts[d]) ?? '', province)}`,
    }[level]
    return { place: { name: shown, detail, at: [lng, lat] }, keys: searchKeys(name, shown, nameEn), full: squash(name) + squash(province), rank: RANK[level] }
  })
}

/** คนเรียกทั้งย่านด้วยชื่อที่ตัดคำนี้ออก เช่น เขาใหญ่ บางแสน */
const AREA_KIND = /^(อุทยานแห่งชาติ|หาด)/u

/** สถานที่จาก OpenStreetMap อยู่หลังชื่อจังหวัด อำเภอ และตำบลเสมอ */
export function buildLandmarkIndex(file: OsmPlacesFile): PlaceIndex {
  return file.places.map(([name, nameEn, kind, district, province, lat, lng]) => ({
    place: { name, detail: `${kind} ${roughArea(district, province)}`, at: [lng, lat] },
    keys: searchKeys(name, nameEn, name.replace(AREA_KIND, '')),
    full: squash(name) + squash(province),
    rank: RANK.landmark,
  }))
}

const NO_MATCH = 9

function matchLevel({ keys, full }: Entry, q: string): number {
  if (keys.includes(q)) return 0
  if (keys.some((k) => k.startsWith(q)) || (q.length > 3 && full.startsWith(q))) return 1
  return q.length > 1 && keys.some((k) => k.includes(q)) ? 2 : NO_MATCH
}

const NEAR_KM = 40

/**
 * ตรงทั้งคำ → ขึ้นต้น → มีคำนั้น แล้วจึงจังหวัด → อำเภอ → ตำบล → สถานที่ และชื่อสั้นก่อน
 * ตำบลและสถานที่ที่ชื่อตรงทั้งคำ เรียงตามจำนวนผลที่อยู่ใกล้กันก่อน เพราะย่านที่คนรู้จักมีที่อื่นนำชื่อไปใช้ต่อ เช่น พัทยาที่ชลบุรี
 */
export function searchPlaces(index: PlaceIndex, text: string, limit = 12): Place[] {
  const qs = queries(text)
  if (qs.length === 0) return []
  const hits = index.map((entry) => ({ entry, match: Math.min(...qs.map((q) => matchLevel(entry, q))) })).filter((h) => h.match < NO_MATCH)
  return hits
    .map(({ entry, match }) => {
      const { place, rank } = entry
      const local = match === 0 && rank >= RANK.subdistrict
      return { place, rank, score: local ? RANK.subdistrict : match * 4 + rank, near: local ? hits.filter((h) => distanceKm(h.entry.place.at, place.at) < NEAR_KM).length : 0 }
    })
    .toSorted((a, b) => a.score - b.score || b.near - a.near || a.rank - b.rank || a.place.name.length - b.place.name.length || a.place.detail.localeCompare(b.place.detail, 'th'))
    .slice(0, limit)
    .map((h) => h.place)
}

export const placeLabel = ({ name, detail }: Place) => `${name} ${detail}`

/** ชื่อที่ตรงทั้งคำ มีมากกว่า 1 เมื่อชื่อซ้ำ พิมพ์แบบ placeLabel จะได้ที่เดียว */
export function exactPlaces(index: PlaceIndex, text: string): Place[] {
  const full = index.filter((e) => squash(placeLabel(e.place)) === squash(text))
  const qs = queries(text)
  return (full.length > 0 ? full : index.filter((e) => qs.some((q) => e.keys.includes(q) || squash(e.place.name) === q))).map((e) => e.place)
}
