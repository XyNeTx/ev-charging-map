import { brandOf, type BrandId } from './brand.ts'
import type { MapStation } from './merge.ts'
import type { Charger, Connector, Station } from './schema.ts'

const STALE_DAYS = 90
const DAY_MS = 86_400_000

/** กำลังที่ใช้เทียบเกณฑ์ ไม่รู้ต่อหัวใช้ของตู้ ไม่รู้ทั้งคู่ = 0 */
export const ratedKw = ({ kw, cabinetKw }: Charger) => kw ?? cabinetKw ?? 0

/** หัว DC ที่ตรงกับรถ */
export const matchingChargers = (station: MapStation, connector: Connector | null) =>
  connector === null ? [] : station.chargers.filter((c) => c.type === 'DC' && c.connector === connector)

/** หัว DC ที่ไม่รู้ชนิด */
export const unknownDcChargers = (station: MapStation) => station.chargers.filter((c) => c.type === 'DC' && c.connector === null)

/** ข้อมูลไม่พอจะบอกว่ามีหัว DC ตรงกับรถไหม */
export const connectorUnknown = (station: MapStation, connector: Connector | null) =>
  connector !== null &&
  matchingChargers(station, connector).length === 0 &&
  (station.chargers.length === 0 || unknownDcChargers(station).length > 0)

/** เปิดอยู่ และคนทั่วไปเข้าได้หรือไม่ทราบ */
export const isOpen = (station: MapStation) => (!station.verified || station.station.status === 'active') && (station.access === 'public' || station.access === null)

/** รู้ว่าไม่ได้เปิดตลอดวัน เวลาเปิดที่ไม่รู้ไม่นับ เพราะเกือบทุกแหล่งไม่บอก */
export const hasLimitedHours = ({ openHours }: Pick<MapStation, 'openHours'>) => openHours !== null && !openHours.includes('24/7')

/** จุดที่รถใช้ได้: เปิดอยู่ เข้าได้หรือไม่ทราบ และมีหัว DC ตรงกับรถ */
export const canUse = (station: MapStation, connector: Connector | null) => isOpen(station) && matchingChargers(station, connector).length > 0

/** เจ้าของโปรเจกต์ให้นับแหล่งภายนอกเป็นยืนยันแล้ว เรื่องที่แหล่งไม่บอก เช่น ชนิดหัว ยังถือว่าไม่รู้ */
export const isConfirmed = (station: MapStation) => station.verified || station.from === 'external'

/** รู้แน่ว่ามีแค่หัวชาร์จช้า */
export const isAcOnly = ({ chargers }: MapStation) => chargers.length > 0 && chargers.every((c) => c.type === 'AC')

/** หัว DC อย่างน้อย 95% เป็น CCS2 จากสถิติ EVAT 30 ก.ย. 2026 (evat.or.th) */
const CCS2_BRANDS: ReadonlySet<BrandId> = new Set(['pluz', 'elex', 'ea', 'evolt', 'spark', 'mea', 'mg', 'altervim', 'onion', 'galvanic', 'chargeplus', 'gwm'])
/** ใช้ได้แม้ไม่มีข้อมูลหัวเลย: สถิติเดียวกันบอกว่าไม่มีหัว AC ส่วน PluZ มี AC บ้าง แต่เจ้าของโปรเจกต์ให้ใช้ */
const MOSTLY_DC: ReadonlySet<BrandId> = new Set(['pluz', 'spark', 'mg', 'gwm'])
/** PEA บอกว่า CHAdeMO มีแค่ 50 kW แรงกว่านี้จึงเป็น CCS2 (pea.co.th/en/knowledge/ev-charging) */
const PEA_CHADEMO_KW = 50

function likelyCcs2(station: MapStation): boolean {
  const brand = brandOf(station)
  const dc = station.chargers.filter((c) => c.type === 'DC')
  if (brand === 'pea') return dc.some((c) => ratedKw(c) > PEA_CHADEMO_KW)
  return CCS2_BRANDS.has(brand) && (dc.length > 0 || MOSTLY_DC.has(brand))
}

/** ไม่รู้ชนิดหัว แต่ข้อมูลของผู้ให้บริการบอกว่าน่าจะเป็น CCS2 ไม่ใช่ข้อมูลรายสาขา จึงไม่นับว่ารู้ชนิดหัวแล้ว */
export const likelyUse = (station: MapStation, connector: Connector | null) => connector === 'CCS2' && isOpen(station) && connectorUnknown(station, connector) && likelyCcs2(station)

/** จุดที่แผนอัตโนมัติเลือกได้เมื่อจุดที่ยืนยันแล้วพาไปไม่ถึง */
export const canPlan = (station: MapStation, connector: Connector | null) => canUse(station, connector) || likelyUse(station, connector)

/** จุดที่ต้องให้ผู้ใช้เช็กเองก่อนออก */
export const needsCheck = (station: MapStation, connector: Connector | null) => !isConfirmed(station) || station.caution !== null || connectorUnknown(station, connector)

/** จุดที่ผู้ใช้เพิ่มเองได้ รวมจุดที่ไม่รู้ชนิดหัว ซึ่งระบบไม่เลือกให้เอง */
export const canAdd = (station: MapStation, connector: Connector | null) => canUse(station, connector) || (isOpen(station) && connectorUnknown(station, connector))

/** วันที่ตรวจล่าสุด จากแหล่งข้อมูลหรือเจ้าของไปมาเอง */
export function checkedOn(station: Station): Date {
  // แหล่งที่ยืนยันแค่เวลาเปิดต้องไม่ทำให้ข้อมูลหัวชาร์จเก่าดูใหม่
  const main = station.sources.filter((s) => s.supports.some((x) => x !== 'openHours'))
  const dates = [...(main.length > 0 ? main : station.sources).map((s) => s.checkedAt), ...(station.ownerVerifiedAt === null ? [] : [station.ownerVerifiedAt])]
  return new Date(Math.max(...dates.map((d) => Date.parse(d))))
}

export const isStale = (station: Station, now: Date) => now.getTime() - checkedOn(station).getTime() > STALE_DAYS * DAY_MS
