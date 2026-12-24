import { distanceKm } from '../../../shared/geo/distance.ts'
import { brandOf } from './brand.ts'
import type { StationPlacesFile, Surroundings } from './place.ts'
import type { Candidate, OpenStation, OsmStation, Station } from './schema.ts'

type Shared = Pick<Station, 'operator' | 'placeName' | 'lat' | 'lng' | 'access' | 'chargers' | 'openHours'>

/** จุดชาร์จที่เว็บใช้ มาจากไฟล์เดียวทั้งจุด ไม่ผสมทีละ field */
export type MapStation = Shared &
  Surroundings &
  (
    | { verified: true; key: string; name: string; station: Station }
    | { verified: false; key: string; name: string | null; from: 'osm' | Exclude<OpenStation['source'], 'alltheplaces'>; editedAt: string | null }
  )

const UNKNOWN_PLACE: Surroundings = { place: null, nearby: [] }

const SAME_PLACE_KM = 0.1
/** พิกัดในชุดข้อมูลสถานที่เป็นตำแหน่งปั๊มหรือห้าง คลาดจากหัวชาร์จได้มากกว่า */
const SAME_VENUE_KM = 0.3
/** ไม่รู้ว่าเจ้าเดียวกันไหม ถือว่าซ้ำเมื่ออยู่ใกล้กว่านี้ */
const UNKNOWN_BRAND_KM = 0.15
const LAT_DEGREE_KM = 110

/** เว็บที่ All the Places รวบรวมมา เป็นรายชื่อที่เจ้าของเผยแพร่เอง จึงนับเป็นยืนยันแล้ว */
const OWN_SITES: Readonly<Record<string, { publisher: string; url: string }>> = {
  ptt_th: { publisher: 'ปตท. ผ่าน All the Places', url: 'https://www.pttstation.com' },
  shell: { publisher: 'Shell ผ่าน All the Places', url: 'https://www.shell.co.th' },
}

/** null = ไม่ใช่รายชื่อจากเว็บของเจ้าของ */
function fromOwnSite({ id, name, operator, placeName, lat, lng, updatedAt }: OpenStation): Station | null {
  const [source, chain = ''] = id.split('/')
  const site = OWN_SITES[chain]
  if (source !== 'alltheplaces' || !site) return null
  return {
    id,
    osmId: null,
    name,
    operator,
    placeName,
    placeType: 'gas',
    lat,
    lng,
    coordPrecision: 'venue',
    access: null,
    chargers: [],
    openHours: null,
    parkingNote: null,
    note: 'เว็บของปั๊มบอกว่ามีที่ชาร์จ แต่ไม่บอกชนิดหัวและกำลัง',
    status: 'active',
    sources: [{ ...site, license: 'CC0-1.0', supports: ['name', 'operator', 'placeName', 'coordinates'], checkedAt: updatedAt }],
    ownerVerifiedAt: null,
  }
}

type Spot = { operator: string | null; name: string | null; lat: number; lng: number }

const shared = ({ operator, placeName, lat, lng, access, chargers, openHours }: Shared): Shared => ({ operator, placeName, lat, lng, access, chargers, openHours })

/** ดูละติจูดก่อน เพราะเทียบทุกคู่แล้วสูตรระยะทางช้า */
const within = (a: Spot, b: Spot, km: number) => Math.abs(a.lat - b.lat) * LAT_DEGREE_KM <= km && distanceKm([a.lng, a.lat], [b.lng, b.lat]) <= km

const squash = (operator: string | null) => operator?.toLowerCase().replace(/[\s.\-_]/g, '') ?? null

function sameOperator(a: Spot, b: Spot): boolean {
  const brand = brandOf(a)
  return brand === 'other' ? a.operator !== null && squash(a.operator) === squash(b.operator) : brand === brandOf(b)
}

const samePlace = (s: Station, o: OsmStation) => s.osmId === o.osmId || (within(s, o, SAME_PLACE_KM) && sameOperator(s, o))

function sameVenue(a: Spot, b: Spot): boolean {
  if (!within(a, b, SAME_VENUE_KM)) return false
  return sameOperator(a, b) || ((brandOf(a) === 'other' || brandOf(b) === 'other') && within(a, b, UNKNOWN_BRAND_KM))
}

/** จุดใน OSM ที่ตรวจแล้วว่าไม่มีจริง */
export const rejectedOsmIds = (candidates: readonly Candidate[]): ReadonlySet<string> =>
  new Set(candidates.flatMap((c) => (c.status === 'rejected' && c.osmId !== null ? [c.osmId] : [])))

/**
 * จุดที่ตรวจแล้วแทนที่คู่ของมันใน OSM เสมอ รวมถึงจุดที่ปิดไปแล้ว เพื่อไม่ให้โผล่กลับมา
 * open ใส่เฉพาะที่ที่สองแหล่งแรกยังไม่มี เพราะบอกแค่ว่ามีที่ชาร์จ
 */
export function mergeStations(stations: readonly Station[], osm: readonly OsmStation[], rejected: ReadonlySet<string>, open: readonly OpenStation[] = []): MapStation[] {
  const mapped = osm.filter((o) => !rejected.has(o.osmId) && !stations.some((s) => samePlace(s, o)))
  const known: Spot[] = [...stations, ...mapped]
  const added = open.filter((o) => {
    if (known.some((k) => sameVenue(k, o))) return false
    known.push(o)
    return true
  })
  return [
    ...stations.filter((s) => s.status !== 'closed').map((s): MapStation => ({ ...shared(s), ...UNKNOWN_PLACE, verified: true, key: s.id, name: s.name, station: s })),
    ...mapped.map((o): MapStation => ({ ...shared({ ...o, placeName: null }), ...UNKNOWN_PLACE, verified: false, key: o.osmId, name: o.name, from: 'osm', editedAt: o.osmEditedAt })),
    ...added.flatMap((o): MapStation[] => {
      const own = fromOwnSite(o)
      if (own) return [{ ...shared(own), ...UNKNOWN_PLACE, verified: true, key: own.id, name: own.name, station: own }]
      if (o.source === 'alltheplaces') return []
      return [{ ...shared({ ...o, access: null, chargers: [], openHours: null }), ...UNKNOWN_PLACE, verified: false, key: o.id, name: o.name, from: o.source, editedAt: o.updatedAt }]
    }),
  ]
}

/** เติมประเภทสถานที่และร้านรอบๆ จุดที่ยังไม่มีในไฟล์คงเป็นไม่รู้ */
export function withPlaces(stations: readonly MapStation[], file: StationPlacesFile): MapStation[] {
  const known = new Map(file.stations.map(([key, place, nearby]) => [key, { place, nearby: nearby.map(([kind, name, meters]) => ({ kind, name, meters })) }]))
  return stations.map((s) => ({ ...s, ...known.get(s.key) }))
}
