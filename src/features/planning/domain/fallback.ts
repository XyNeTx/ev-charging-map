import { canChoose } from '../../stations/domain/usable.ts'
import type { OnRoute } from './along.ts'
import { detourKm, drivenKm } from './battery.ts'
import { arrive, drive, walk, type Stop, type Trip } from './trip.ts'

export type Option = { point: OnRoute; arrive: number }

/** ถ้าชาร์จที่ point ไม่ได้: จุดที่รถใช้ได้ถัดไป คิดจากเข้าไปที่ point แล้วกลับออกมา */
export function nextIfUnavailable(trip: Trip, point: OnRoute, percent: number): (Option & { driveKm: number }) | null {
  const next = trip.points.slice(trip.points.indexOf(point) + 1).find((p) => p.station.key !== point.station.key && canChoose(p.station, trip.dcConnector))
  if (!next) return null
  const driveKm = detourKm(point.offKm) + drivenKm(point.km, next.km, trip.ferries) + detourKm(next.offKm)
  return { point: next, driveKm, arrive: arrive(trip, { km: point.km, offKm: point.offKm, percent }, next) }
}

/** จุดสำรองของจุดแวะที่ index: ก่อนหน้า 1 ถัดไป 1 ที่ไปถึงได้จากจุดแวะก่อนหน้าโดยไม่ต่ำกว่าแบตสำรอง */
export function alternatives(trip: Trip, stops: readonly Stop[], index: number): Option[] {
  const stop = stops[index]
  if (!stop) return []
  const { from } = walk(trip, stops.slice(0, index))
  const at = trip.points.indexOf(stop.point)
  const fits = (p: OnRoute) => p.km > from.km && p.station.key !== stop.point.station.key && canChoose(p.station, trip.dcConnector) && drive(trip, from, p).lowest >= trip.reservePercent
  const found = [trip.points.slice(0, at).findLast(fits), trip.points.slice(at + 1).find(fits)]
  return found.filter((p) => p !== undefined).map((point) => ({ point, arrive: arrive(trip, from, point) }))
}
