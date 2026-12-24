import type { Vehicle } from '../domain/vehicle.ts'
import { canPlan, isConfirmed, likelyUse, matchingChargers, unknownDcChargers } from '../../stations/domain/usable.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import type { OnRoute } from '../domain/along.ts'
import { batteryStatus, detourKm, drivenKm } from '../domain/battery.ts'
import { autoPlan } from '../domain/auto-plan.ts'
import { longGaps, type Gap } from '../domain/gaps.ts'
import { arrive, drive, evaluate, walk, type Evaluation, type Stop, type Trip } from '../domain/trip.ts'
import { replanRest, setChargeTo } from './plan-edit.ts'

/** likely = น่าจะมีหัวตรงกับรถ แต่ยังไม่ยืนยัน */
type Closest = { point: OnRoute; arrive: number; km: number; likely: boolean }

export type Answer =
  /** alone = ถ้าไม่ชาร์จเลย */
  | { kind: 'ok'; stops: number; arrive: number; alone: Pick<Evaluation, 'end' | 'emptyKm'> }
  /** หมดกลางทาง จัดจุดที่เหลือใหม่ช่วยได้ */
  | { kind: 'empty'; km: number }
  /** ต่ำกว่าแบตสำรอง จัดจุดที่เหลือใหม่ช่วยได้ */
  | { kind: 'low' }
  /** แบตตอนออกไม่พอไปถึงจุดชาร์จโดยเหลือเท่าที่เผื่อไว้ แต่ถ้าชาร์จก่อนออกจะไปได้ first = จุดใกล้สุดที่ยังไปถึง */
  | { kind: 'charge-first'; first: Closest | null }
  /** จุดแวะเดิมใช้ได้ ถ้าชาร์จที่จุดแวะที่ number ให้มากขึ้น */
  | { kind: 'charge-more'; number: number }
  /** ไม่พบจุดที่ไปต่อได้ */
  | { kind: 'stuck'; km: number }

const isFine = ({ stops, end }: Evaluation) => end.status === 'ok' && stops.every((s) => s.status === 'ok')

/** จุดใกล้สุดที่แบตตอนออกยังไปถึง แม้ถึงแล้วจะต่ำกว่าที่เผื่อไว้ จุดที่รู้ว่ารถใช้ได้มาก่อนจุดที่แค่น่าจะใช้ได้ */
function closestCharger(trip: Trip): Closest | null {
  const { from } = walk(trip, [])
  const near = trip.points.flatMap((point) => {
    const { percent, lowest } = drive(trip, from, point)
    if (lowest <= 0 || !canPlan(point.station, trip.dcConnector)) return []
    return [{ point, arrive: percent, km: drivenKm(0, point.km, trip.ferries) + detourKm(point.offKm), likely: likelyUse(point.station, trip.dcConnector) }]
  })
  return near.toSorted((a, b) => Number(a.likely) - Number(b.likely) || a.km - b.km)[0] ?? null
}

/** บรรทัดบนสุดของแผน */
export function answerOf(trip: Trip, stops: readonly Stop[]): Answer {
  const { end, emptyKm, stops: arrivals } = evaluate(trip, stops)
  const fine = end.arrive !== null && end.status === 'ok' ? { kind: 'ok' as const, stops: stops.length, arrive: end.arrive, alone: evaluate(trip, []) } : null
  if (fine && arrivals.every((s) => s.status === 'ok')) return fine
  const rest = replanRest(trip, stops)
  if (!rest.helps) {
    // ออกด้วยแบตน้อย จุดแรกจึงต่ำกว่าที่เผื่อไว้แน่ๆ การ์ดของจุดนั้นเตือนอยู่แล้ว
    if (fine && arrivals[0]?.status === 'low' && arrivals.slice(1).every((s) => s.status === 'ok')) return fine
    const more = stops.findIndex((s, i) => s.chargeTo < 100 && isFine(evaluate(trip, setChargeTo(stops, i, 100))))
    if (more !== -1) return { kind: 'charge-more', number: more + 1 }
    const full = stops.length === 0 ? autoPlan({ ...trip, startPercent: 100 }) : null
    return full && (full.complete || full.stops.length > 0) ? { kind: 'charge-first', first: closestCharger(trip) } : { kind: 'stuck', km: rest.reachKm }
  }
  return emptyKm === null ? { kind: 'low' } : { kind: 'empty', km: emptyKm }
}

export type Segment = {
  /** ระยะขับ รวมออกจากจุดก่อนหน้าและเข้าจุดถัดไป */
  driveKm: number
  /** % ตอนออก null = ไปไม่ถึงต้นช่วงนี้ */
  leave: number | null
  arrive: number | null
  points: { point: OnRoute; arrive: number | null }[]
  gaps: Gap[]
  /** แบตเมื่อถึงปลายทางก่อนเริ่มขากลับ undefined = ไม่ได้กลับรถในช่วงนี้ */
  turn: { arrive: number | null } | undefined
}

/** ช่วงระหว่างจุดแวะ มีมากกว่าจำนวนจุดแวะ 1 เสมอ */
export function segmentsOf(trip: Trip, stops: readonly Stop[]): Segment[] {
  const gaps = longGaps(trip)
  const { stops: arrivals, end } = evaluate(trip, stops)
  return [...stops.map((s) => s.point), null].map((to, i) => {
    const reached = arrivals.slice(0, i).every((s) => s.status !== 'unreachable')
    const { from } = walk(trip, stops.slice(0, i))
    const toKm = to?.km ?? trip.totalKm
    const at = (km: number, offKm: number) => (reached ? arrive(trip, from, { km, offKm }) : null)
    // จุดชาร์จที่ปลายทางอยู่ในช่วงสุดท้ายด้วย
    const inside = (km: number) => km >= from.km && (to === null || km < toKm)
    // ดูจากขา ไม่ใช่ กม. เพราะจุดใกล้ปลายทางมี กม. เท่ากับจุดกลับรถพอดีได้
    const turnsHere = (stops[i - 1]?.point.leg ?? 0) === 0 && (to?.leg ?? 1) === 1
    const stopKeys = [stops[i - 1], stops[i]].map((s) => s?.point)
    return {
      driveKm: detourKm(from.offKm) + drivenKm(from.km, toKm, trip.ferries) + detourKm(to?.offKm ?? 0),
      leave: reached ? from.percent : null,
      arrive: (to ? arrivals[i] : end)?.arrive ?? null,
      points: trip.points.filter((p) => inside(p.km) && !stopKeys.includes(p)).map((point) => ({ point, arrive: at(point.km, point.offKm) })),
      gaps: gaps.filter((g) => inside(g.fromKm)),
      turn: trip.turnKm !== null && turnsHere ? { arrive: at(trip.turnKm, 0) } : undefined,
    }
  })
}

export type StationFilter = { hub: boolean; fast: boolean; verified: boolean; operator: string | null }
export const NO_FILTER: StationFilter = { hub: false, fast: false, verified: false, operator: null }

const HUB_HEADS = 4
const FAST_KW = 150

/** นับหัว DC ที่น่าจะเป็น CCS2 ด้วย ไม่รู้จำนวนหัว = ไม่นับเป็น hub, ไม่รู้ทั้ง kW ต่อหัวและของตู้ = ไม่ผ่าน filter kW */
export function passes(station: MapStation, connector: Vehicle['dcConnector'], filter: StationFilter): boolean {
  const heads = likelyUse(station, connector) ? unknownDcChargers(station) : matchingChargers(station, connector)
  if (filter.hub && heads.reduce((sum, c) => sum + (c.count ?? 0), 0) < HUB_HEADS) return false
  if (filter.fast && !heads.some((c) => (c.kw ?? c.cabinetKw ?? 0) >= FAST_KW)) return false
  if (filter.verified && !isConfirmed(station)) return false
  return filter.operator === null || station.operator === filter.operator
}

export type ChangeOption = { point: OnRoute; arrive: number; low: boolean }

/** จุดที่ไปถึงได้จากจุดก่อนหน้า: ไม่ต่ำกว่าสำรองเรียงจากไกลสุดก่อน แล้วตามด้วยจุดที่ต่ำกว่าสำรอง */
export function changeOptions(trip: Trip, stops: readonly Stop[], index: number): ChangeOption[] {
  const { from } = walk(trip, stops.slice(0, index))
  const previous = stops[index - 1]?.point
  return trip.points
    .filter((p) => p.km > from.km && p.station.key !== previous?.station.key && canPlan(p.station, trip.dcConnector))
    .flatMap((point) => {
      const { percent, lowest } = drive(trip, from, point)
      const status = batteryStatus(lowest, trip.reservePercent)
      return status === 'unreachable' ? [] : [{ point, arrive: percent, low: status === 'low' }]
    })
    .toSorted((a, b) => Number(a.low) - Number(b.low) || b.point.km - a.point.km)
}
