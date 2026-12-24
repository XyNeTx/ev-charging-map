import type { LngLat } from '../../../shared/geo/distance.ts'
import { canUse, isConfirmed } from '../../stations/domain/usable.ts'
import { evaluate, kmAtPercent, walk, type Stop, type Trip } from '../domain/trip.ts'

/** route = ปกติ, low = ต่ำกว่าแบตสำรอง, after = หลังจากที่แผนไปต่อไม่ได้ */
export type RoutePart = { kind: 'route' | 'low' | 'after'; fromKm: number; toKm: number }

/** แบ่งเส้นทางตามแบต stuck = ส่วนที่แบตไม่พอเพราะไม่พบจุดให้แวะ */
export function routeParts(trip: Trip, stops: readonly Stop[], stuck: boolean): RoutePart[] {
  const short = stuck ? 'after' : 'low'
  const { stops: arrivals } = evaluate(trip, stops)
  const parts = [...stops.map((s) => s.point.km), trip.totalKm].flatMap((toKm, i): RoutePart[] => {
    const { from } = walk(trip, stops.slice(0, i))
    const reached = arrivals.slice(0, i).every((s) => s.status !== 'unreachable')
    const reserveKm = reached ? Math.min(toKm, Math.max(from.km, kmAtPercent(trip, from, trip.reservePercent))) : (stops[i - 1]?.point.km ?? 0)
    return [
      { kind: 'route', fromKm: reached ? from.km : reserveKm, toKm: reserveKm },
      { kind: short, fromKm: reserveKm, toKm },
    ]
  })
  return parts.filter((p) => p.toKm > p.fromKm)
}

export type StopPin = { key: string; at: LngLat; km: number; verified: boolean; numbers: number[] }

/** แวะที่เดิมทั้งขาไปและขากลับรวมเป็นหมุดเดียว */
export function stopPins(stops: readonly Stop[]): StopPin[] {
  const pins = new Map<string, StopPin>()
  for (const [i, { point }] of stops.entries()) {
    const { station } = point
    const pin = pins.get(station.key)
    if (pin) pin.numbers.push(i + 1)
    else pins.set(station.key, { key: station.key, at: [station.lng, station.lat], km: point.km, verified: isConfirmed(station), numbers: [i + 1] })
  }
  return [...pins.values()]
}

export type StationDot = { at: LngLat; verified: boolean }

/** จุดอื่นที่รถใช้ได้ จุดเดียวแสดงครั้งเดียวแม้ผ่านสองขา */
export function stationDots(trip: Trip, stops: readonly Stop[]): StationDot[] {
  const used = new Set(stops.map((s) => s.point.station.key))
  const dots = new Map<string, StationDot>()
  for (const { station } of trip.points) {
    if (!used.has(station.key) && canUse(station, trip.dcConnector)) dots.set(station.key, { at: [station.lng, station.lat], verified: isConfirmed(station) })
  }
  return [...dots.values()]
}
