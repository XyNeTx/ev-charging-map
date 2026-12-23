import type { MapStation } from '../domain/merge.ts'
import type { Charger, Connector } from '../domain/schema.ts'
import { checkedOn, isStale, matchingChargers } from '../domain/usable.ts'

export const connectorName = (connector: Connector | null) => (connector === null ? 'ไม่ทราบชนิดหัว' : connector === 'other' ? 'หัวอื่น' : connector)

export const stationName = (s: MapStation) => s.name ?? s.operator ?? 'จุดชาร์จไม่ทราบชื่อ'

const describeCharger = ({ connector, kw, count }: Charger) => [connectorName(connector), kw === null ? '' : `${kw} kW`, count === null ? '' : `${count} หัว`].filter((x) => x !== '').join(' ')

export const describeChargers = (chargers: readonly Charger[]) => (chargers.length === 0 ? 'ไม่ทราบชนิดหัว' : chargers.map(describeCharger).join(', '))

/** เรื่องที่ผู้ใช้ต้องรู้ก่อนเลือกจุดนี้ */
export function stationWarnings(s: MapStation, connector: Connector | null, now: Date): string[] {
  const warnings: string[] = []
  if (!s.verified) warnings.push('ยังไม่ได้ตรวจ')
  else if (s.station.status === 'unavailable') warnings.push('ใช้ไม่ได้ตอนตรวจล่าสุด')
  else if (isStale(s.station, now)) warnings.push('ข้อมูลเก่า')
  if (s.access === null) warnings.push('ไม่ทราบว่าเปิดให้คนทั่วไปไหม')
  if (s.access === 'customer') warnings.push('เฉพาะลูกค้าของสถานที่')
  if (s.access === 'restricted') warnings.push('ไม่เปิดให้คนทั่วไป')
  if (s.chargers.length > 0 && matchingChargers(s, connector).length === 0) warnings.push(`หัว ${[...new Set(s.chargers.map((c) => connectorName(c.connector)))].join(', ')} ใช้ชาร์จ DC กับรถคันนี้ไม่ได้`)
  return warnings
}

const thaiDate = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric', calendar: 'gregory', timeZone: 'Asia/Bangkok' })

export function dataDate(s: MapStation): string {
  if (s.verified) return `ตรวจล่าสุด ${thaiDate.format(checkedOn(s.station))}`
  return `จาก OpenStreetMap แก้ล่าสุด ${s.osmEditedAt === null ? 'ไม่ทราบ' : thaiDate.format(new Date(s.osmEditedAt))}`
}
