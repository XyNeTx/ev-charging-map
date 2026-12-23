import type { MapStation } from './merge.ts'
import type { Connector, Station } from './schema.ts'

const STALE_DAYS = 90
const DAY_MS = 86_400_000

/** หัว DC ที่ตรงกับรถ */
export const matchingChargers = (station: MapStation, connector: Connector | null) =>
  connector === null ? [] : station.chargers.filter((c) => c.type === 'DC' && c.connector === connector)

/** จุดที่รถใช้ได้: เปิดอยู่ เข้าได้หรือไม่ทราบ และมีหัว DC ตรงกับรถ */
export function canUse(station: MapStation, connector: Connector | null): boolean {
  return (!station.verified || station.station.status === 'active') && (station.access === 'public' || station.access === null) && matchingChargers(station, connector).length > 0
}

/** วันที่ตรวจล่าสุด จากแหล่งข้อมูลหรือเจ้าของไปมาเอง */
export function checkedOn(station: Station): Date {
  const dates = [...station.sources.map((s) => s.checkedAt), ...(station.ownerVerifiedAt === null ? [] : [station.ownerVerifiedAt])]
  return new Date(Math.max(...dates.map((d) => Date.parse(d))))
}

export const isStale = (station: Station, now: Date) => now.getTime() - checkedOn(station).getTime() > STALE_DAYS * DAY_MS
