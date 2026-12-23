import { stationWarnings } from '../../stations/ui/labels.ts'
import type { OnRoute } from '../domain/along.ts'
import { shownPercent } from '../domain/battery.ts'
import type { Trip } from '../domain/trip.ts'

export const pointWarnings = (point: OnRoute, trip: Trip) => [
  ...(point.backup ? [`จุดสำรอง ห่าง ${point.offKm.toFixed(1)} กม.`] : []),
  ...stationWarnings(point.station, trip.dcConnector, trip.now),
]

export const leftText = (arrive: number | null) => (arrive === null || arrive <= 0 ? 'ไปไม่ถึง' : `เหลือ ${shownPercent(arrive)}%`)

const SIDES = { same: 'คาดว่าอยู่ฝั่งเดียวกัน', opposite: 'คาดว่าอยู่ฝั่งตรงข้าม' }

export function roadText({ offKm, side }: OnRoute, detour: number): string {
  const sideText = side === null ? 'ไม่ทราบฝั่ง' : SIDES[side]
  return `ห่าง ${offKm.toFixed(1)} กม. ขับเข้าราว ${detour.toFixed(1)} กม. ไป-กลับ ${(detour * 2).toFixed(1)} กม. ${sideText}`
}
