import type { MapStation } from '../../stations/domain/merge.ts'
import { isConfirmed } from '../../stations/domain/usable.ts'
import { hoursText, shopHours, shortName, stationWarnings } from '../../stations/ui/labels.ts'
import type { OnRoute } from '../domain/along.ts'
import { shownPercent } from '../domain/battery.ts'
import type { nextIfUnavailable } from '../domain/fallback.ts'
import type { Gap } from '../domain/gaps.ts'
import type { Trip } from '../domain/trip.ts'

export const pointWarnings = (point: OnRoute, trip: Trip) => [
  ...stationWarnings(point.station, trip.dcConnector),
  ...(point.backup ? [`ห่างจากเส้นทาง ${point.offKm.toFixed(1)} กม.`] : []),
]

/** เช่น "กม. 420 ขาไป PEA VOLTA" */
export const whereText = ({ km, leg, station }: OnRoute, trip: Trip) =>
  [`กม. ${km.toFixed(0)}`, trip.turnKm === null ? null : leg === 0 ? 'ขาไป' : 'ขากลับ', station.operator].filter((x) => x !== null).join(' ')

export const percentText = (arrive: number | null) => (arrive === null || arrive <= 0 ? 'ไปไม่ถึง' : `${shownPercent(arrive)}%`)

/** เช่น "12.4 กม. ขับราว 1 ชม. 5 นาที" estimated = ระยะมาจากเส้นตรง ไม่ใช่ถนนจริง */
export function driveText({ km, minutes }: { km: number; minutes: number | null }, estimated: boolean): string {
  if (minutes === null) return `${estimated ? 'ประมาณ ' : ''}${km.toFixed(1)} กม.`
  const total = Math.max(1, Math.round(minutes))
  const hours = Math.floor(total / 60)
  const rest = total % 60
  return `${km.toFixed(1)} กม. ขับราว ${[hours > 0 ? `${hours} ชม.` : '', rest > 0 ? `${rest} นาที` : ''].filter((x) => x !== '').join(' ')}`
}

/** เวลาเปิดและเรื่องที่ยังไม่แน่ของจุดที่แนะนำให้ไป ต่อท้ายประโยค */
export const stationNotes = ({ openHours, caution }: MapStation) =>
  [openHours === null ? null : shopHours(openHours.includes('24/7') ? '24/7' : hoursText(openHours)), caution].map((x) => (x === null ? '' : ` ${x}`)).join('')

/** ช่วงยาวคิดจากจุดที่รู้ว่าหัวตรงกับรถ จึงห้ามบอกว่าไม่มีจุดชาร์จ */
export const gapText = ({ driveKm }: Gap) => `ช่วง ${driveKm.toFixed(0)} กม. ก่อนถึงที่นี่เราไม่พบจุดที่รู้ว่าใช้กับรถนี้ได้`

/** จุดที่ไปต่อเมื่อชาร์จที่นี่ไม่ได้ risky = ถึงแล้วต่ำกว่าแบตสำรอง */
export function fallbackText(next: ReturnType<typeof nextIfUnavailable>, reservePercent: number): { text: string; risky: boolean } {
  if (!next) return { text: 'เราไม่พบจุดถัดไป อาจมีจุดที่เรายังไม่รู้', risky: true }
  const { station } = next.point
  const text = `ไปต่อที่ ${shortName(station)} อีก ${next.driveKm.toFixed(0)} กม. ${next.arrive > 0 ? `แบตจะเหลือ ${percentText(next.arrive)}` : 'แต่แบตไม่พอไปถึง'}${isConfirmed(station) ? '' : ' (ยังไม่ยืนยันว่ามีจริง)'}${stationNotes(station)}`
  return { text, risky: next.arrive < reservePercent }
}

const SIDES = { same: 'คาดว่าอยู่ฝั่งเดียวกัน', opposite: 'คาดว่าอยู่ฝั่งตรงข้าม' }

export function roadText({ offKm, side }: OnRoute, detour: number): string {
  const sideText = side === null ? 'ไม่ทราบฝั่ง' : SIDES[side]
  return `ห่าง ${offKm.toFixed(1)} กม. ขับเข้าราว ${detour.toFixed(1)} กม. ไป-กลับ ${(detour * 2).toFixed(1)} กม. ${sideText}`
}
