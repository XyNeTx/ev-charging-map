import { stationWarnings } from '../../stations/ui/labels.ts'
import type { OnRoute } from '../domain/along.ts'
import { shownPercent } from '../domain/battery.ts'
import type { Trip } from '../domain/trip.ts'

export const pointWarnings = (point: OnRoute, trip: Trip) => [
  ...stationWarnings(point.station, trip.dcConnector, trip.now),
  ...(point.backup ? [`ห่างจากเส้นทาง ${point.offKm.toFixed(1)} กม.`] : []),
]

/** เช่น "กม. 420 ขาไป PEA VOLTA" */
export const whereText = ({ km, leg, station }: OnRoute, trip: Trip) =>
  [`กม. ${km.toFixed(0)}`, trip.turnKm === null ? null : leg === 0 ? 'ขาไป' : 'ขากลับ', station.operator].filter((x) => x !== null).join(' ')

export const percentText = (arrive: number | null) => (arrive === null || arrive <= 0 ? 'ไปไม่ถึง' : `${shownPercent(arrive)}%`)

const SIDES = { same: 'คาดว่าอยู่ฝั่งเดียวกัน', opposite: 'คาดว่าอยู่ฝั่งตรงข้าม' }

export function roadText({ offKm, side }: OnRoute, detour: number): string {
  const sideText = side === null ? 'ไม่ทราบฝั่ง' : SIDES[side]
  return `ห่าง ${offKm.toFixed(1)} กม. ขับเข้าราว ${detour.toFixed(1)} กม. ไป-กลับ ${(detour * 2).toFixed(1)} กม. ${sideText}`
}
