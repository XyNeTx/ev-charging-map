import { brandOf } from './brand.ts'
import type { MapStation } from './merge.ts'
import type { Connector, Station } from './schema.ts'

const STALE_DAYS = 90
const DAY_MS = 86_400_000

/** หัว DC ที่ตรงกับรถ */
export const matchingChargers = (station: MapStation, connector: Connector | null) =>
  connector === null ? [] : station.chargers.filter((c) => c.type === 'DC' && c.connector === connector)

/** ข้อมูลไม่พอจะบอกว่ามีหัว DC ตรงกับรถไหม */
export const connectorUnknown = (station: MapStation, connector: Connector | null) =>
  connector !== null &&
  matchingChargers(station, connector).length === 0 &&
  (station.chargers.length === 0 || station.chargers.some((c) => c.type === 'DC' && c.connector === null))

/** เปิดอยู่ และคนทั่วไปเข้าได้หรือไม่ทราบ */
export const isOpen = (station: MapStation) => (!station.verified || station.station.status === 'active') && (station.access === 'public' || station.access === null)

/** รู้ว่าไม่ได้เปิดตลอดวัน เวลาเปิดที่ไม่รู้ไม่นับ เพราะเกือบทุกแหล่งไม่บอก */
export const hasLimitedHours = ({ openHours }: Pick<MapStation, 'openHours'>) => openHours !== null && !openHours.includes('24/7')

/** จุดที่รถใช้ได้: เปิดอยู่ เข้าได้หรือไม่ทราบ และมีหัว DC ตรงกับรถ */
export const canUse = (station: MapStation, connector: Connector | null) => isOpen(station) && matchingChargers(station, connector).length > 0

const isExternal = (station: MapStation) => !station.verified && station.from === 'external'

/** จุดที่แผนเลือกให้เองได้ จุดภายนอกยังไม่มีใครตรวจ ผู้ใช้ต้องเพิ่มเองแม้แหล่งบอกชนิดหัว */
export const canChoose = (station: MapStation, connector: Connector | null) => canUse(station, connector) && !isExternal(station)

/** PluZ ที่ไม่รู้ชนิดหัว สถิติของผู้ให้บริการบอกว่าหัว DC เกือบทั้งหมดเป็น CCS2 แต่ไม่บอกรายสาขา จึงไม่นับเป็นยืนยันแล้ว */
export const likelyUse = (station: MapStation, connector: Connector | null) => connector === 'CCS2' && brandOf(station) === 'pluz' && !isExternal(station) && isOpen(station) && connectorUnknown(station, connector)

/** จุดที่แผนอัตโนมัติเลือกได้เมื่อจุดที่ยืนยันแล้วพาไปไม่ถึง */
export const canPlan = (station: MapStation, connector: Connector | null) => canChoose(station, connector) || likelyUse(station, connector)

/** จุดที่ต้องให้ผู้ใช้เช็กเองก่อนออก */
export const needsCheck = (station: MapStation, connector: Connector | null) => !station.verified || station.caution !== null || connectorUnknown(station, connector)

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
