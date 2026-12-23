import type { RouteOption } from '../../routing/domain/route.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { stationsAlong, type OnRoute } from './along.ts'
import { arrivePercent, batteryStatus, detourKm, drivenKm, kmAfterDriving, type BatteryStatus, type Ferries } from './battery.ts'
import type { Vehicle } from './vehicle.ts'

type Settings = Pick<Vehicle, 'dcConnector' | 'kmPerPercent'> & {
  /** % แบตตอนออกจากต้นทาง */
  startPercent: number
  reservePercent: number
  now: Date
}

export type Trip = Settings & {
  totalKm: number
  /** กม. ที่ถึงปลายทางแล้วเริ่มขากลับ null = ขาเดียว */
  turnKm: number | null
  ferries: Ferries
  points: readonly OnRoute[]
}
export type Stop = { point: OnRoute; chargeTo: number }

/** legs = ขาไป และขากลับถ้ามี */
export function createTrip(legs: readonly RouteOption[], stations: readonly MapStation[], settings: Settings): Trip {
  const ferries: Ferries = []
  let totalKm = 0
  for (const leg of legs) {
    for (const f of leg.ferries) ferries.push({ fromKm: totalKm + f.fromKm, toKm: totalKm + f.toKm })
    totalKm += leg.distanceKm
  }
  const turnKm = legs.length > 1 ? (legs[0]?.distanceKm ?? null) : null
  return { ...settings, totalKm, turnKm, ferries, points: stationsAlong(legs, stations) }
}

export type At = Pick<OnRoute, 'km' | 'offKm'>
export type From = At & { percent: number }

const departure = (trip: Trip): From => ({ km: 0, offKm: 0, percent: trip.startPercent })
export const destination = (trip: Trip): At => ({ km: trip.totalKm, offKm: 0 })

/** % เมื่อขับจาก from ถึง to รวมระยะเข้าออก */
export function arrive(trip: Trip, from: From, to: At): number {
  return arrivePercent({ start: from.percent, km: drivenKm(from.km, to.km, trip.ferries), startDetourStraightKm: from.offKm, detourStraightKm: to.offKm }, trip.kmPerPercent)
}

/** กม. บนเส้นทางที่แบตลดถึง percent */
export const kmAtPercent = (trip: Trip, from: From, percent: number) =>
  kmAfterDriving(from.km, Math.max(0, (from.percent - percent) * trip.kmPerPercent - detourKm(from.offKm)), trip.ferries)

/** arrive เป็น null เมื่อไปไม่ถึงจุดก่อนหน้า */
export type Arrival = { arrive: number | null; status: BatteryStatus }
export type Evaluation = {
  stops: (Arrival & { point: OnRoute; chargeTo: number | null })[]
  end: Arrival
  /** กม. ที่แบตหมด null = ถึงปลายทาง */
  emptyKm: number | null
}

/** เหมือน evaluate แต่คืนสถานะหลังจุดแวะสุดท้ายด้วย เพื่อจัดจุดต่อ */
export function walk(trip: Trip, stops: readonly Stop[]): Evaluation & { from: From } {
  let from = departure(trip)
  let emptyKm: number | null = null
  const visit = (to: At): Arrival => {
    if (emptyKm !== null) return { arrive: null, status: 'unreachable' }
    const percent = arrive(trip, from, to)
    const status = batteryStatus(percent, trip.reservePercent)
    if (status === 'unreachable') emptyKm = Math.min(to.km, kmAtPercent(trip, from, 0))
    return { arrive: percent, status }
  }
  const results = stops.map(({ point, chargeTo }) => {
    const arrival = visit(point)
    if (arrival.arrive === null || arrival.status === 'unreachable') return { ...arrival, point, chargeTo: null }
    const percent = Math.min(100, Math.max(chargeTo, arrival.arrive))
    from = { km: point.km, offKm: point.offKm, percent }
    return { ...arrival, point, chargeTo: percent }
  })
  return { stops: results, end: visit(destination(trip)), emptyKm, from }
}

/** คิดแบตตามจุดแวะที่กำหนด ไม่เปลี่ยนจุดใดเอง stops ต้องเรียงตาม กม. */
export function evaluate(trip: Trip, stops: readonly Stop[]): Evaluation {
  const { stops: results, end, emptyKm } = walk(trip, stops)
  return { stops: results, end, emptyKm }
}
