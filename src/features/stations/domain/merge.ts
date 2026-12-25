import { distanceKm } from '../../../shared/geo/distance.ts'
import { brandOf, type BrandId } from './brand.ts'
import type { StationPlacesFile, Surroundings } from './place.ts'
import type { Candidate, ExternalStation, OpenStation, OsmStation, Station } from './schema.ts'

type Shared = Pick<Station, 'operator' | 'placeName' | 'lat' | 'lng' | 'access' | 'chargers' | 'openHours'>

/** จุดชาร์จที่เว็บใช้ มาจากไฟล์เดียวทั้งจุด ไม่ผสมทีละ field ยกเว้นหัว DC เมื่อจุดนั้นไม่มี */
export type MapStation = Shared &
  Surroundings & {
    /** เรื่องที่แหล่งข้อมูลขัดกันหรือไม่แน่ใจ ต้องบอกผู้ใช้ */
    caution: string | null
    /** กำลังไฟและจำนวนหัวยืมมาจากจุดภายนอก ไม่ใช่จากแหล่งของจุดนี้ */
    outsidePower?: true
    /** ชนิดหัวมาจากสถิติทั้งเครือข่าย ไม่ใช่รายสาขา */
    networkConnector?: true
  } & (
   
    | { verified: true; key: string; name: string; station: Station }
    | { verified: false; key: string; name: string | null; from: 'osm' | 'external' | Exclude<OpenStation['source'], 'alltheplaces'>; editedAt: string | null }
  )

const UNKNOWN_PLACE: Surroundings = { place: null, sure: false, nearby: [] }

const SAME_PLACE_KM = 0.1
/** พิกัดในชุดข้อมูลสถานที่เป็นตำแหน่งปั๊มหรือห้าง คลาดจากหัวชาร์จได้มากกว่า */
const SAME_VENUE_KM = 0.3
/** ไม่รู้ว่าเจ้าเดียวกันไหม ถือว่าซ้ำเมื่ออยู่ใกล้กว่านี้ */
const UNKNOWN_BRAND_KM = 0.15
/** ชื่อกลางๆ หรือชื่อบริษัทเจ้าของปั๊ม ไม่ได้บอกว่าใครให้บริการหัวชาร์จ */
const NO_OPERATOR = /^(ev|ev (charging )?station|super fast|private)$|\boil\b/i
const LAT_DEGREE_KM = 110

/** เว็บที่ All the Places รวบรวมมา เป็นรายชื่อที่เจ้าของเผยแพร่เอง จึงนับเป็นยืนยันแล้ว */
const OWN_SITES: Readonly<Record<string, { publisher: string; url: string }>> = {
  ptt_th: { publisher: 'ปตท. ผ่าน All the Places', url: 'https://www.pttstation.com' },
  shell: { publisher: 'Shell ผ่าน All the Places', url: 'https://www.shell.co.th' },
}

/** เว็บของเจ้าของลงพิกัดไม่ตรงกับที่อยู่ ห้ามแก้ไฟล์ด้วยมือ จึงเตือนแทน */
const WRONG_PLACE: ReadonlySet<string> = new Set(['alltheplaces/ptt_th/15297'])

/** จุดภายนอกที่เป็นคนละแห่งกับจุดข้างๆ แม้เครือข่ายเดียวกัน ไม่รวมและไม่ให้ยืมหัว */
const SEPARATE: ReadonlySet<string> = new Set(['ext/14.735639,100.102898/PEAVOLTA'])

const PEA_TWO_PINS = 'PEA ลงตำแหน่งไว้สองที่ไม่ตรงกัน เช็กในแอป PEA VOLTA ก่อนไป'
const NETWORK_HEADS = 'ชนิดหัวมาจากสถิติของผู้ให้บริการ ไม่ใช่รายสาขา เช็กในแอปก่อนไป'

/** จุดตรวจแล้วที่หลักฐานบางเรื่องยังไม่แน่ แผนยังใช้ได้แต่เลือกจุดอื่นก่อน */
const CHECKED_CAUTION: ReadonlyMap<string, string> = new Map([
  ...['186', '187', '262'].map((n) => [`pea-volta-no-${n}`, PEA_TWO_PINS] as const),
  ...['03', '07', '08', '10', '11', '15', '24'].map((n) => [`trat-${n}`, NETWORK_HEADS] as const),
  ['pea-volta-no-386', 'PEA บอกว่าเป็นตู้ 120 kW แต่ไม่บอกชนิดหัว จุดแบบเดียวกันเป็น CCS2 เช็กในแอปก่อนไป'],
  ['ptt-khaem-son', 'เว็บ ปตท. ไม่ได้ลงว่าปั๊มนี้มีที่ชาร์จ ข้อมูลมาจากเว็บรวมสถานี เช็กในแอปก่อนไป'],
])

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

/**
 * ตาราง EVAT 30 ก.ย. 2026 (evat.or.th) นับหัวของแต่ละเครือข่ายทั้งประเทศ แยกเป็น CCS2, CHAdeMO และ Type 2
 * หัว AC ทุกหัวในตารางเป็น Type 2 ส่วนเครือข่ายใน CCS2_ONLY ไม่มี CHAdeMO เลย
 */
const CCS2_ONLY: ReadonlySet<BrandId> = new Set(['ea', 'spark', 'mg', 'altervim', 'chargeplus', 'gwm'])
const TYPE2_ONLY: ReadonlySet<BrandId> = new Set([...CCS2_ONLY, 'pluz', 'elex', 'pea', 'rever', 'evolt', 'mea', 'onion', 'galvanic'])

/** เติมชนิดหัวที่ไม่รู้จากสถิติของเครือข่าย หัว DC ต้องเตือน เพราะแผนใช้เลือกจุด */
function withNetworkConnector(s: MapStation): MapStation {
  const brand = brandOf(s)
  const fills = (c: Shared['chargers'][number]) => c.connector === null && (c.type === 'DC' ? CCS2_ONLY : TYPE2_ONLY).has(brand)
  const filled = s.chargers.filter(fills)
  if (filled.length === 0) return s
  const chargers = s.chargers.map((c) => (fills(c) ? { ...c, connector: c.type === 'DC' ? ('CCS2' as const) : ('Type2' as const) } : c))
  return { ...s, chargers, networkConnector: true, caution: s.caution ?? (filled.some((c) => c.type === 'DC') ? NETWORK_HEADS : null) }
}

export type Spot = { operator: string | null; name: string | null; lat: number; lng: number }

const shared = ({ operator, placeName, lat, lng, access, chargers, openHours }: Shared): Shared => ({ operator, placeName, lat, lng, access, chargers, openHours })

export const spanKm = (a: Spot, b: Spot) => distanceKm([a.lng, a.lat], [b.lng, b.lat])

/** ดูละติจูดก่อน เพราะเทียบทุกคู่แล้วสูตรระยะทางช้า */
const within = (a: Spot, b: Spot, km: number) => Math.abs(a.lat - b.lat) * LAT_DEGREE_KM <= km && spanKm(a, b) <= km

const nearest = (stations: readonly Station[], to: Spot) => stations.reduce<Station | undefined>((best, s) => (best && spanKm(best, to) <= spanKm(s, to) ? best : s), undefined)

const squash = (operator: string | null) => operator?.toLowerCase().replace(/[\s.\-_]/g, '') ?? null

function sameOperator(a: Spot, b: Spot): boolean {
  const brand = brandOf(a)
  return brand === 'other' ? a.operator !== null && squash(a.operator) === squash(b.operator) : brand === brandOf(b)
}

const samePlace = (s: Station, o: OsmStation) => s.osmId === o.osmId || (within(s, o, SAME_PLACE_KM) && sameOperator(s, o))

const unknownOperator = (s: Spot) => brandOf(s) === 'other' && (s.operator === null || NO_OPERATOR.test(s.operator))

export function sameVenue(a: Spot, b: Spot): boolean {
  if (!within(a, b, SAME_VENUE_KM)) return false
  return sameOperator(a, b) || ((unknownOperator(a) || unknownOperator(b)) && within(a, b, UNKNOWN_BRAND_KM))
}

/** เว็บของปั๊มไม่บอกชนิดหัว ถ้ามีคนลงไว้ใน OSM ใช้ของ OSM แต่ต้องบอกว่ายังไม่ยืนยัน */
function withOsmHeads(own: Station, found: OsmStation | undefined): { station: Station; caution: string | null } {
  if (WRONG_PLACE.has(own.id)) return { station: own, caution: 'ตำแหน่งบนแผนที่ไม่ตรงกับที่อยู่ของปั๊ม เช็กที่อยู่ก่อนไป' }
  if (!found) return { station: own, caution: null }
  const { osmId, chargers, osmEditedAt } = found
  const source = { url: `https://www.openstreetmap.org/${osmId}`, publisher: 'OpenStreetMap contributors', license: 'ODbL 1.0', supports: ['chargers' as const], checkedAt: osmEditedAt ?? new Date(0).toISOString() }
  return { station: { ...own, osmId, chargers, note: 'เว็บของปั๊มบอกว่ามีที่ชาร์จ ส่วนหัวชาร์จมาจาก OpenStreetMap', sources: [...own.sources, source] }, caution: 'หัวชาร์จมาจาก OpenStreetMap ยังไม่ยืนยัน เช็กในแอปก่อนไป' }
}

/** ติดกันแค่นี้น่าจะเป็นหัวเดียวกัน */
const SAME_HEADS_KM = 0.05

/** จุดจากแหล่งอื่นที่น่าจะเป็นของ Tesla ซึ่งเว็บ Tesla บอกว่าใช้ได้เฉพาะรถ Tesla */
function teslaDoubt(s: Spot, stations: readonly Station[]): string | null {
  if (brandOf(s) === 'tesla') return /destination/i.test(s.name ?? '') ? null : 'Supercharger ในไทยที่เราตรวจได้ใช้ได้เฉพาะรถ Tesla เช็กก่อนไป'
  const beside = unknownOperator(s) && stations.some((t) => t.access === 'restricted' && brandOf(t) === 'tesla' && within(s, t, SAME_HEADS_KM))
  return beside ? 'อยู่ติดที่ชาร์จเฉพาะรถ Tesla น่าจะเป็นหัวเดียวกัน' : null
}

/** ยืมหัวจากจุดภายนอกได้ ไม่รวมจุดที่คนทั่วไปใช้ไม่ได้ */
export const canBorrow = ({ chargers, access }: Pick<MapStation, 'chargers' | 'access'>) => !chargers.some((c) => c.type === 'DC') && access !== 'restricted' && access !== 'customer'

/**
 * หัวของจุดภายนอกที่มี DC และซ้ำกับจุดที่มีอยู่ ให้จุดที่ใกล้สุดจุดเดียว เพราะปั๊มขาเข้ากับขาออกอยู่ใกล้กัน
 * ไม่เอาชนิดหัวมาด้วย เพราะจุดเดิมน่าเชื่อถือกว่าและไม่ได้บอกไว้
 */
function outsideHeads(known: readonly Spot[], external: readonly Omit<ExternalStation, 'source'>[]): ReadonlyMap<Spot, Shared['chargers']> {
  const found = new Map<Spot, { km: number; chargers: Shared['chargers'] }>()
  for (const e of external) {
    if (SEPARATE.has(e.id) || !e.chargers.some((c) => c.type === 'DC')) continue
    const chargers = e.chargers.map((c) => ({ ...c, connector: null }))
    const [spot] = known.filter((k) => sameVenue(k, e)).toSorted((a, b) => spanKm(a, e) - spanKm(b, e))
    if (!spot) continue
    const km = spanKm(spot, e)
    if (km < (found.get(spot)?.km ?? Infinity)) found.set(spot, { km, chargers })
  }
  return new Map([...found].map(([spot, { chargers }]) => [spot, chargers]))
}

/** จุดใน OSM ที่ตรวจแล้วว่าไม่มีจริง */
export const rejectedOsmIds = (candidates: readonly Candidate[]): ReadonlySet<string> =>
  new Set(candidates.flatMap((c) => (c.status === 'rejected' && c.osmId !== null ? [c.osmId] : [])))

/**
 * ที่เดียวกันจากหลายแหล่ง ใช้แหล่งที่น่าเชื่อถือกว่า เรียงจาก
 * 1. จุดที่ตรวจแล้ว รวมถึงจุดที่ปิดไปแล้ว เพื่อไม่ให้โผล่กลับมา
 * 2. รายชื่อจากเว็บของเจ้าของปั๊ม แต่ละชื่อเป็นคนละปั๊มแม้อยู่ใกล้กัน เช่น ขาเข้ากับขาออก
 * 3. OSM
 * 4. ชุดข้อมูลสถานที่อื่น ใส่เฉพาะที่ที่แหล่งก่อนหน้าไม่มี
 * 5. จุดภายนอก ใส่เฉพาะที่ที่แหล่งก่อนหน้าไม่มี แต่ละชื่อเป็นคนละแห่ง ที่ซ้ำให้ยืมหัวเมื่อจุดเดิมไม่มีหัว DC
 */
export function mergeStations(stations: readonly Station[], osm: readonly OsmStation[], rejected: ReadonlySet<string>, open: readonly OpenStation[] = [], external: readonly Omit<ExternalStation, 'source'>[] = []): MapStation[] {
  const own = open.flatMap((o) => fromOwnSite(o) ?? []).filter((o) => !stations.some((s) => sameVenue(s, o)))
  const points = osm.filter((o) => !rejected.has(o.osmId) && !stations.some((s) => samePlace(s, o)))
  // จุดที่ OSM บอกว่าจำกัดคนใช้ เป็นคนละจุดกับที่ปั๊มเปิดให้ลูกค้า
  const mapped = points.filter((o) => o.access === 'restricted' || o.access === 'customer' || !own.some((p) => sameVenue(p, o)))
  // หัวชาร์จใน OSM เป็นของปั๊มที่ใกล้สุดปั๊มเดียว
  const heads = new Map(points.filter((o) => o.chargers.length > 0 && !mapped.includes(o)).map((o) => [nearest(own, o)?.id, o]))
  const known: Spot[] = [...stations, ...own, ...mapped]
  const added = open.filter((o) => {
    if (o.source === 'alltheplaces' || known.some((k) => sameVenue(k, o))) return false
    known.push(o)
    return true
  })
  const outside = external.filter((c) => SEPARATE.has(c.id) || !known.some((k) => sameVenue(k, c)))
  const borrowed = outsideHeads(known, external)
  const withPower = (spot: Spot, s: MapStation): MapStation => {
    const lent = borrowed.get(spot)
    if (!lent || !canBorrow(s)) return s
    // จุดเดิมรู้หัว AC อยู่แล้ว ยืมแค่ DC จะได้ไม่นับ AC ซ้ำ
    const chargers = s.chargers.length === 0 ? lent : lent.filter((c) => c.type === 'DC')
    return { ...s, chargers: [...s.chargers, ...chargers], outsidePower: true }
  }
  const merged: MapStation[] = [
    ...stations.filter((s) => s.status !== 'closed').map((s) => withPower(s, { ...shared(s), ...UNKNOWN_PLACE, caution: CHECKED_CAUTION.get(s.id) ?? null, verified: true, key: s.id, name: s.name, station: s })),
    ...own.map((o): MapStation => {
      const { station, caution } = withOsmHeads(o, heads.get(o.id))
      return withPower(o, { ...shared(station), ...UNKNOWN_PLACE, caution, verified: true, key: o.id, name: o.name, station })
    }),
    ...mapped.map((o): MapStation => {
      const caution = teslaDoubt(o, stations)
      return withPower(o, { ...shared({ ...o, access: caution === null ? o.access : null, placeName: null }), ...UNKNOWN_PLACE, caution, verified: false, key: o.osmId, name: o.name, from: 'osm', editedAt: o.osmEditedAt })
    }),
    ...added.flatMap((o): MapStation[] => {
      if (o.source === 'alltheplaces') return []
      return [withPower(o, { ...shared({ ...o, access: null, chargers: [], openHours: null }), ...UNKNOWN_PLACE, caution: teslaDoubt(o, stations), verified: false, key: o.id, name: o.name, from: o.source, editedAt: o.updatedAt })]
    }),
    ...outside.map((c): MapStation => ({ ...shared({ ...c, placeName: null, access: null }), ...UNKNOWN_PLACE, caution: teslaDoubt(c, stations), verified: false, key: c.id, name: c.name, from: 'external', editedAt: c.updatedAt })),
  ]
  return merged.map(withNetworkConnector)
}

/** เติมประเภทสถานที่และร้านรอบๆ จุดที่ยังไม่มีในไฟล์คงเป็นไม่รู้ */
export function withPlaces(stations: readonly MapStation[], file: StationPlacesFile): MapStation[] {
  const known = new Map(file.stations.map(([key, place, sure, nearby]) => [key, { place, sure, nearby: nearby.map(([kind, name, meters, hours]) => ({ kind, name, meters, hours })) }]))
  return stations.map((s) => ({ ...s, ...known.get(s.key) }))
}
