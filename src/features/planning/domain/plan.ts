import type { MapStation } from '../../stations/domain/merge.ts'
import type { Station, Vehicle } from '../../stations/domain/schema.ts'
import type { RouteOption } from '../../routing/infrastructure/osrm.ts'
import { stationsAlong, type OnRoute } from './along.ts'
import { arrivePercent, batteryStatus, detourKm, drivenKm, kmAfterDriving, type BatteryStatus, type Ferries } from './battery.ts'

const CHARGE_TO = 80
const MIN_APART_KM = 20
const MAX_STOPS = 25
const SIMILAR_KM = 10
const LONG_GAP_KM = 80
const STALE_DAYS = 90
const DAY_MS = 86_400_000

type Settings = Pick<Vehicle, 'dcConnector' | 'kmPerPercent'> & {
  /** % แบตตอนออกจากต้นทาง */
  startPercent: number
  reservePercent: number
  now: Date
}

export type Trip = Settings & { totalKm: number; ferries: Ferries; points: readonly OnRoute[] }
export type Stop = { point: OnRoute; chargeTo: number }

/** legs = ขาไป และขากลับถ้ามี */
export function createTrip(legs: readonly RouteOption[], stations: readonly MapStation[], settings: Settings): Trip {
  const ferries: Ferries = []
  let totalKm = 0
  for (const leg of legs) {
    for (const f of leg.ferries) ferries.push({ fromKm: totalKm + f.fromKm, toKm: totalKm + f.toKm })
    totalKm += leg.distanceKm
  }
  return { ...settings, totalKm, ferries, points: stationsAlong(legs, stations) }
}

const matching = (station: MapStation, connector: Vehicle['dcConnector']) =>
  connector === null ? [] : station.chargers.filter((c) => c.type === 'DC' && c.connector === connector)

/** จุดที่รถใช้ได้: เปิดอยู่ เข้าได้หรือไม่ทราบ และมีหัว DC ตรงกับรถ */
export function canUse(station: MapStation, connector: Vehicle['dcConnector']): boolean {
  return (!station.verified || station.station.status === 'active') && (station.access === 'public' || station.access === null) && matching(station, connector).length > 0
}

/** วันที่ตรวจล่าสุด จากแหล่งข้อมูลหรือเจ้าของไปมาเอง */
export function checkedOn(station: Station): Date {
  const dates = [...station.sources.map((s) => s.checkedAt), ...(station.ownerVerifiedAt === null ? [] : [station.ownerVerifiedAt])]
  return new Date(Math.max(...dates.map((d) => Date.parse(d))))
}

export const isStale = (station: Station, now: Date) => now.getTime() - checkedOn(station).getTime() > STALE_DAYS * DAY_MS

type At = Pick<OnRoute, 'km' | 'offKm'>
type From = At & { percent: number }

const departure = (trip: Trip): From => ({ km: 0, offKm: 0, percent: trip.startPercent })
const destination = (trip: Trip): At => ({ km: trip.totalKm, offKm: 0 })

function arrive(trip: Trip, from: From, to: At): number {
  return arrivePercent({ start: from.percent, km: drivenKm(from.km, to.km, trip.ferries), startDetourStraightKm: from.offKm, detourStraightKm: to.offKm }, trip.kmPerPercent)
}

/** กม. บนเส้นทางที่แบตลดถึง percent */
const kmAtPercent = (trip: Trip, from: From, percent: number) =>
  kmAfterDriving(from.km, Math.max(0, (from.percent - percent) * trip.kmPerPercent - detourKm(from.offKm)), trip.ferries)

/** arrive เป็น null เมื่อไปไม่ถึงจุดก่อนหน้า */
export type Arrival = { arrive: number | null; status: BatteryStatus }
export type Evaluation = {
  stops: (Arrival & { point: OnRoute; chargeTo: number | null })[]
  end: Arrival
  /** กม. ที่แบตหมด null = ถึงปลายทาง */
  emptyKm: number | null
}

function walk(trip: Trip, stops: readonly Stop[]): Evaluation & { from: From } {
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

export type Plan = {
  stops: Stop[]
  /** false = ไม่พบจุดที่ไปต่อได้ในข้อมูลของเรา */
  complete: boolean
  /** กม. ที่ไปได้ก่อนแบตต่ำกว่าสำรอง */
  reachKm: number
}

type Picker = (candidates: readonly OnRoute[], fromKm: number) => OnRoute | undefined

const farthest = (points: readonly OnRoute[]) => points.reduce<OnRoute | undefined>((best, p) => (best && best.km >= p.km ? best : p), undefined)

/** 0 ดีที่สุด: ตรวจแล้วครบเงื่อนไข, ตรวจแล้ว, ยังไม่ได้ตรวจแต่เข้าง่าย, ยังไม่ได้ตรวจ */
function tier({ station, backup }: OnRoute, now: Date): number {
  const easy = station.access === 'public' && !backup
  if (!station.verified) return easy ? 2 : 3
  return easy && !isStale(station.station, now) ? 0 : 1
}

/** ใช้กลุ่มแรกที่ไปได้อย่างน้อยครึ่งของจุดไกลสุด แล้วในช่วง 10 กม. ท้ายเลือกจุดที่มีหัวใช้ได้มากสุด */
function pickBest(trip: Trip): Picker {
  const heads = ({ station }: OnRoute) => matching(station, trip.dcConnector).reduce((sum, c) => sum + (c.count ?? 1), 0)
  return (candidates, fromKm) => {
    const half = ((farthest(candidates)?.km ?? fromKm) - fromKm) / 2
    for (const level of [0, 1, 2, 3]) {
      const group = candidates.filter((p) => tier(p, trip.now) === level)
      const last = farthest(group)
      if (!last || last.km - fromKm < half) continue
      return group.filter((p) => p.km >= last.km - SIMILAR_KM).toSorted((a, b) => heads(b) - heads(a) || b.km - a.km || a.offKm - b.offKm)[0]
    }
    return undefined
  }
}

function extend(trip: Trip, keep: readonly Stop[], pick: Picker): Plan {
  const stops = [...keep]
  const start = walk(trip, keep)
  if (start.emptyKm !== null && start.stops.some((s) => s.status === 'unreachable')) return { stops, complete: false, reachKm: start.emptyKm }
  let { from } = start
  while (arrive(trip, from, destination(trip)) < trip.reservePercent) {
    const last = stops.at(-1)?.point
    const { km: fromKm } = from
    const candidates = trip.points.filter(
      (p) =>
        p.km > (last ? last.km + MIN_APART_KM : 0) &&
        p.station.key !== last?.station.key &&
        canUse(p.station, trip.dcConnector) &&
        arrive(trip, from, p) >= trip.reservePercent,
    )
    const point = stops.length < MAX_STOPS ? pick(candidates, fromKm) : undefined
    if (!point) return { stops, complete: false, reachKm: Math.min(trip.totalKm, kmAtPercent(trip, from, trip.reservePercent)) }
    const chargeTo = Math.max(CHARGE_TO, arrive(trip, from, point))
    stops.push({ point, chargeTo })
    from = { km: point.km, offKm: point.offKm, percent: chargeTo }
  }
  return { stops, complete: true, reachKm: trip.totalKm }
}

/**
 * จัดจุดแวะให้ถึงปลายทางโดยไม่ต่ำกว่าแบตสำรอง keep = จุดแวะที่ผู้ใช้เลือกไว้แล้ว ไม่ถูกเปลี่ยน
 * ถ้าเลือกจุดที่ตรวจแล้วก่อนแล้วไปต่อไม่ได้ จะลองใหม่โดยใช้จุดไกลสุดไม่ว่าตรวจแล้วหรือไม่
 */
export function autoPlan(trip: Trip, keep: readonly Stop[] = []): Plan {
  const preferred = extend(trip, keep, pickBest(trip))
  if (preferred.complete) return preferred
  const longest = extend(trip, keep, farthest)
  return longest.complete || longest.reachKm > preferred.reachKm ? longest : preferred
}

export type Option = { point: OnRoute; arrive: number }

/** ถ้าชาร์จที่ point ไม่ได้: จุดที่รถใช้ได้ถัดไป คิดจากเข้าไปที่ point แล้วกลับออกมา */
export function nextIfUnavailable(trip: Trip, point: OnRoute, percent: number): (Option & { driveKm: number }) | null {
  const next = trip.points.slice(trip.points.indexOf(point) + 1).find((p) => p.station.key !== point.station.key && canUse(p.station, trip.dcConnector))
  if (!next) return null
  const driveKm = detourKm(point.offKm) + drivenKm(point.km, next.km, trip.ferries) + detourKm(next.offKm)
  return { point: next, driveKm, arrive: percent - driveKm / trip.kmPerPercent }
}

/** จุดสำรองของจุดแวะที่ index: ก่อนหน้า 1 ถัดไป 1 ที่ไปถึงได้จากจุดแวะก่อนหน้าโดยไม่ต่ำกว่าแบตสำรอง */
export function alternatives(trip: Trip, stops: readonly Stop[], index: number): Option[] {
  const stop = stops[index]
  if (!stop) return []
  const { from } = walk(trip, stops.slice(0, index))
  const at = trip.points.indexOf(stop.point)
  const fits = (p: OnRoute) => p.km > from.km && p.station.key !== stop.point.station.key && canUse(p.station, trip.dcConnector) && arrive(trip, from, p) >= trip.reservePercent
  const found = [trip.points.slice(0, at).findLast(fits), trip.points.slice(at + 1).find(fits)]
  return found.filter((p) => p !== undefined).map((point) => ({ point, arrive: arrive(trip, from, point) }))
}

export type Gap = { fromKm: number; toKm: number; driveKm: number }

/** ช่วงเกิน 80 กม. ที่ไม่พบจุดที่รถใช้ได้ นับข้ามขา รวมต้นกับปลาย และนับจุดที่ยังไม่ได้ตรวจด้วย */
export function longGaps(trip: Trip): Gap[] {
  const marks = [0, ...trip.points.filter((p) => canUse(p.station, trip.dcConnector)).map((p) => p.km), trip.totalKm]
  return marks
    .slice(1)
    .map((toKm, i) => {
      const fromKm = marks[i] ?? 0
      return { fromKm, toKm, driveKm: drivenKm(fromKm, toKm, trip.ferries) }
    })
    .filter((g) => g.driveKm > LONG_GAP_KM)
}
