import { canPlan, canUse, hasLimitedHours, isConfirmed, isStale, likelyUse, matchingChargers } from '../../stations/domain/usable.ts'
import type { OnRoute } from './along.ts'
import { arrive, destination, drive, kmAtPercent, walk, type Stop, type Trip } from './trip.ts'

export const CHARGE_TO = 80
const MIN_APART_KM = 20
const MAX_STOPS = 25
const SIMILAR_KM = 10

export type Plan = {
  stops: Stop[]
  /** false = ไม่พบจุดที่ไปต่อได้ในข้อมูลของเรา */
  complete: boolean
  /** กม. ที่ไปได้ก่อนแบตต่ำกว่าสำรอง */
  reachKm: number
}

type Picker = (candidates: readonly OnRoute[], fromKm: number) => OnRoute | undefined

const farthest = (points: readonly OnRoute[]) => points.reduce<OnRoute | undefined>((best, p) => (best && best.km >= p.km ? best : p), undefined)

/** 0 ดีที่สุด: ตรวจแล้วครบเงื่อนไข, ตรวจแล้ว, ยังไม่ได้ตรวจแต่เข้าง่าย, ยังไม่ได้ตรวจ หัวชาร์จที่ยังไม่ยืนยัน หรือเปิดเป็นเวลา นับเป็นยังไม่ได้ตรวจ เพราะไม่รู้ว่าจะไปถึงกี่โมง 4 และ 5 = ไม่รู้ชนิดหัว: 4 มีจริงและอยู่ริมทาง 5 ที่เหลือ */
function tier({ station, backup }: OnRoute, { now, dcConnector }: Trip): number {
  if (likelyUse(station, dcConnector)) return isConfirmed(station) && !backup ? 4 : 5
  const easy = station.access === 'public' && !backup
  if (!isConfirmed(station) || station.caution !== null || hasLimitedHours(station)) return easy ? 2 : 3
  return easy && !(station.verified && isStale(station.station, now)) ? 0 : 1
}

/** ใช้กลุ่มแรกที่ไปได้อย่างน้อยครึ่งของจุดไกลสุด แล้วในช่วง 10 กม. ท้ายเลือกจุดที่มีหัวใช้ได้มากสุด */
function pickBest(trip: Trip): Picker {
  const heads = ({ station }: OnRoute) => matchingChargers(station, trip.dcConnector).reduce((sum, c) => sum + (c.count ?? 1), 0)
  return (candidates, fromKm) => {
    const half = ((farthest(candidates)?.km ?? fromKm) - fromKm) / 2
    for (const level of [0, 1, 2, 3, 4, 5]) {
      const group = candidates.filter((p) => tier(p, trip) === level)
      const last = farthest(group)
      if (!last || last.km - fromKm < half) continue
      return group.filter((p) => p.km >= last.km - SIMILAR_KM).toSorted((a, b) => heads(b) - heads(a) || b.km - a.km || a.offKm - b.offKm)[0]
    }
    return undefined
  }
}

function extend(trip: Trip, keep: readonly Stop[], pick: Picker, usable: typeof canUse): Plan {
  const stops = [...keep]
  const start = walk(trip, keep)
  if (start.emptyKm !== null && start.stops.some((s) => s.status === 'unreachable')) return { stops, complete: false, reachKm: start.emptyKm }
  let { from } = start
  while (drive(trip, from, destination(trip)).lowest < trip.reservePercent) {
    const last = stops.at(-1)?.point
    const { km: fromKm } = from
    const candidates = trip.points.filter(
      (p) =>
        (!last || p.km > last.km + MIN_APART_KM) &&
        p.station.key !== last?.station.key &&
        usable(p.station, trip.dcConnector) &&
        drive(trip, from, p).lowest >= trip.reservePercent,
    )
    const point = stops.length < MAX_STOPS ? pick(candidates, fromKm) : undefined
    if (!point) return { stops, complete: false, reachKm: Math.min(trip.totalKm, kmAtPercent(trip, from, trip.reservePercent)) }
    const chargeTo = Math.max(CHARGE_TO, arrive(trip, from, point))
    stops.push({ point, chargeTo })
    from = { km: point.km, offKm: point.offKm, percent: chargeTo }
  }
  return { stops, complete: true, reachKm: trip.totalKm }
}

/** ถ้าเลือกจุดที่ตรวจแล้วก่อนแล้วไปต่อไม่ได้ จะลองใหม่โดยใช้จุดไกลสุดไม่ว่าตรวจแล้วหรือไม่ */
function attempt(trip: Trip, keep: readonly Stop[], usable: typeof canUse): Plan {
  const preferred = extend(trip, keep, pickBest(trip), usable)
  return preferred.complete ? preferred : better(preferred, extend(trip, keep, farthest, usable))
}

const better = (plan: Plan, next: Plan) => (next.complete || next.reachKm > plan.reachKm ? next : plan)

/**
 * จัดจุดแวะให้ถึงปลายทางโดยไม่ต่ำกว่าแบตสำรอง keep = จุดแวะที่ผู้ใช้เลือกไว้แล้ว ไม่ถูกเปลี่ยน
 * จุดที่ไม่รู้ชนิดหัวเข้ามาเฉพาะเมื่อจุดที่ยืนยันแล้วพาไปไม่ครบทาง
 */
export function autoPlan(trip: Trip, keep: readonly Stop[] = []): Plan {
  const confirmed = attempt(trip, keep, canUse)
  if (confirmed.complete) return confirmed
  const extended = attempt(trip, confirmed.stops, canPlan)
  if (extended.complete) return extended
  // ทิ้งจุดท้ายของแผนที่ยืนยันแล้วได้ เฉพาะเมื่อแลกกับการถึงปลายทาง
  for (let n = confirmed.stops.length - 1; n >= keep.length; n--) {
    const replan = attempt(trip, confirmed.stops.slice(0, n), canPlan)
    if (replan.complete) return replan
  }
  return better(confirmed, extended)
}
