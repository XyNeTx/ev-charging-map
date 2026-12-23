import type { LngLat } from '../../../shared/geo/distance.ts'
import type { FindRoutes, RouteOption } from '../../routing/domain/route.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { autoPlan, type Plan } from '../domain/auto-plan.ts'
import { longGaps, type Gap } from '../domain/gaps.ts'
import { createTrip, evaluate, type Evaluation, type Settings, type Trip } from '../domain/trip.ts'

export type Leg = { route: RouteOption; snapKm: { from: number; to: number } }
export type LegsResult =
  | { status: 'ok'; legs: Leg[] }
  /** leg: 0 = ขาไป, 1 = ขากลับ */
  | { status: 'no-route' | 'too-far-from-road'; leg: number }
  | { status: 'none-chosen'; leg: number; found: number }

type Journey = {
  from: LngLat
  to: LngLat
  round: boolean
  /** เลือกเส้นทางจากที่หาได้ ไม่ใส่ = เส้นสั้นที่สุด */
  choose?: (routes: readonly RouteOption[]) => RouteOption | undefined
}

/** หาเส้นทางทีละขา ขากลับหาแยกเสมอ เพราะกลับเส้นขาไปจะผิดฝั่งและผิดทางวันเวย์ */
export async function findLegs(findRoutes: FindRoutes, { from, to, round, choose = ([first]) => first }: Journey): Promise<LegsResult> {
  const legs: Leg[] = []
  const ways = round ? ([[from, to], [to, from]] as const) : ([[from, to]] as const)
  for (const [leg, [start, end]] of ways.entries()) {
    const result = await findRoutes(start, end)
    if (result.status !== 'ok') return { status: result.status, leg }
    const route = choose(result.routes)
    if (!route) return { status: 'none-chosen', leg, found: result.routes.length }
    legs.push({ route, snapKm: result.snapKm })
  }
  return { status: 'ok', legs }
}

export type TripPlan = { trip: Trip; plan: Plan; evaluation: Evaluation; gaps: Gap[] }

/** จัดจุดแวะและคำเตือนของเส้นทางที่เลือกแล้ว */
export function planLegs(routes: readonly RouteOption[], stations: readonly MapStation[], settings: Settings): TripPlan {
  const trip = createTrip(routes, stations, settings)
  const plan = autoPlan(trip)
  return { trip, plan, evaluation: evaluate(trip, plan.stops), gaps: longGaps(trip) }
}
