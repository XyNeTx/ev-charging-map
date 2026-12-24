import type { MapStation } from '../domain/merge.ts'
import type { Charger, Connector } from '../domain/schema.ts'
import { checkedOn, connectorUnknown, isStale, matchingChargers } from '../domain/usable.ts'

export const connectorName = (connector: Connector | null) => (connector === null ? 'ไม่ทราบชนิดหัว' : connector === 'other' ? 'หัวอื่น' : connector)

export const stationName = (s: MapStation) => s.name ?? s.operator ?? 'จุดชาร์จไม่ทราบชื่อ'

/** ชื่อที่ตัดผู้ให้บริการนำหน้าออก ใช้เมื่อแสดงผู้ให้บริการแยกบรรทัดอยู่แล้ว */
export function shortName(s: MapStation): string {
  const name = stationName(s)
  return s.operator !== null && name.startsWith(`${s.operator} `) ? name.slice(s.operator.length + 1) : name
}

/** หัว DC ถ้ามี ไม่มีจึงดูหัว AC เพราะคนเลือกจุดจากหัวที่เร็วที่สุด */
function fastest({ chargers }: MapStation): readonly Charger[] {
  const dc = chargers.filter((c) => c.type === 'DC')
  return dc.length > 0 ? dc : chargers
}

/** เช่น "120 kW" "ตู้ 120 kW" หรือ "AC 22 kW" null = ไม่ทราบ */
export function topPower(s: MapStation): string | null {
  const heads = fastest(s)
  const known = heads.flatMap((c) => (c.kw === null ? [] : [c.kw]))
  const cabinets = heads.flatMap((c) => c.cabinetKw ?? [])
  if (known.length > 0) return `${heads[0]?.type === 'AC' ? 'AC ' : ''}${Math.max(...known)} kW`
  return cabinets.length > 0 ? `ตู้ ${Math.max(...cabinets)} kW` : null
}

/** จำนวนหัวกลุ่มเดียวกับ topPower null = ไม่ทราบจำนวนครบทุกแบบ */
export function headCount(s: MapStation): string | null {
  const heads = fastest(s)
  if (heads.length === 0 || heads.some((c) => c.count === null)) return null
  return `${heads.reduce((sum, c) => sum + (c.count ?? 0), 0)} หัว`
}

/** ข้อความใต้หมุด ว่าง = ไม่รู้ทั้งความเร็วและจำนวนหัว */
export const pinText = (s: MapStation) => [topPower(s), headCount(s)].filter((x) => x !== null).join(' · ')

/** หัว DC ที่ใช้กับรถคันนี้ได้ */
export function usableHeads(s: MapStation, connector: Connector | null): string {
  const heads = matchingChargers(s, connector)
  if (heads.length === 0) return s.chargers.length === 0 || connectorUnknown(s, connector) ? 'ไม่ทราบชนิดหัว' : 'ใช้กับรถคันนี้ไม่ได้'
  const counts = heads.flatMap((c) => (c.count === null ? [] : [c.count]))
  const powers = heads.flatMap((c) => (c.kw === null ? [] : [c.kw]))
  const cabinets = heads.flatMap((c) => c.cabinetKw ?? [])
  const count = counts.length === heads.length ? `ใช้ได้ ${counts.reduce((a, b) => a + b, 0)} หัว` : 'ใช้ได้ ไม่ทราบจำนวนหัว'
  if (powers.length > 0) return `${count} แรงสุด ${Math.max(...powers)} kW`
  return cabinets.length > 0 ? `${count} ตู้ ${Math.max(...cabinets)} kW` : count
}

const describeCharger = ({ type, connector, kw, cabinetKw, count }: Charger) =>
  [connector === null ? `${type} ไม่ทราบชนิดหัว` : connectorName(connector), kw === null ? (cabinetKw === undefined ? '' : `ตู้ ${cabinetKw} kW`) : `${kw} kW`, count === null ? '' : `${count} หัว`].filter((x) => x !== '').join(' ')

export const describeChargers = (chargers: readonly Charger[]) => (chargers.length === 0 ? 'ไม่ทราบชนิดหัว' : chargers.map(describeCharger).join(', '))

/** เรื่องที่ผู้ใช้ต้องรู้ก่อนเลือกจุดนี้ */
export function stationWarnings(s: MapStation, connector: Connector | null): string[] {
  const warnings: string[] = []
  if (!s.verified) warnings.push('ยังไม่ยืนยันว่ามีจริง')
  else if (s.station.status === 'unavailable') warnings.push('ใช้ไม่ได้ตอนตรวจล่าสุด')
  if (s.access === null) warnings.push('ไม่แน่ใจว่าคนทั่วไปใช้ได้')
  if (s.access === 'customer') warnings.push('เฉพาะลูกค้าของสถานที่')
  if (s.access === 'restricted') warnings.push('ไม่เปิดให้คนทั่วไป')
  if (connectorUnknown(s, connector)) warnings.push(`ไม่รู้ว่ามีหัว ${connectorName(connector)} ไหม เช็กในแอปก่อนไป`)
  else if (connector !== null && matchingChargers(s, connector).length === 0) warnings.push(`${[...new Set(s.chargers.map((c) => connectorName(c.connector)))].join(', ')} ใช้ชาร์จ DC กับรถคันนี้ไม่ได้`)
  return warnings
}

const thaiDate = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric', calendar: 'gregory', timeZone: 'Asia/Bangkok' })

/** บอกรวมครั้งเดียวต่อหน้า เพราะข้อมูลส่วนใหญ่เก่าพร้อมกัน ใส่ทุกจุดแล้วคำเตือนอื่นจะไม่เด่น */
export function staleNote(stations: readonly MapStation[], now: Date): string | null {
  const dates = stations.flatMap((s) => (s.verified && isStale(s.station, now) ? [checkedOn(s.station).getTime()] : []))
  return dates.length === 0 ? null : `ข้อมูลจุดชาร์จตรวจไว้ตั้งแต่ ${thaiDate.format(Math.min(...dates))} เช็กในแอปผู้ให้บริการก่อนออก`
}

export const SOURCE_NAMES = { osm: 'OpenStreetMap', alltheplaces: 'All the Places', foursquare: 'Foursquare OS Places', overture: 'Overture Maps' }

export function dataDate(s: MapStation): string {
  if (s.verified) return `ตรวจล่าสุด ${thaiDate.format(checkedOn(s.station))}`
  return `จาก ${SOURCE_NAMES[s.from]} แก้ล่าสุด ${s.editedAt === null ? 'ไม่ทราบ' : thaiDate.format(new Date(s.editedAt))}`
}
