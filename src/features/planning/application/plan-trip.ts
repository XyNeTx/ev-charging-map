import type { LngLat } from '../../../shared/geo/distance.ts'
import { similarRoute } from '../../routing/domain/label.ts'
import type { FindRoutes, RouteOption } from '../../routing/domain/route.ts'
import { autoPlan, type Plan } from '../domain/auto-plan.ts'
import { longGaps, type Gap } from '../domain/gaps.ts'
import { evaluate, type Evaluation, type Trip } from '../domain/trip.ts'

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
  /** เลือกเส้นทางของแต่ละขา ไม่ใส่ = ขาไปสั้นที่สุด ขากลับใกล้เคียงขาไปที่สุด */
  choose?: (routes: readonly RouteOption[]) => RouteOption | undefined
}

/** หาเส้นทางทีละขา ขากลับหาแยกเสมอ เพราะกลับเส้นขาไปจะผิดฝั่งและผิดทางวันเวย์ */
export async function findLegs(findRoutes: FindRoutes, { from, to, round, choose }: Journey): Promise<LegsResult> {
  const legs: Leg[] = []
  const ways = round ? ([[from, to], [to, from]] as const) : ([[from, to]] as const)
  for (const [leg, [start, end]] of ways.entries()) {
    const result = await findRoutes(start, end)
    if (result.status !== 'ok') return { status: result.status, leg }
    const [first] = legs
    const route = choose ? choose(result.routes) : first ? similarRoute(result.routes, first.route) : result.routes[0]
    if (!route) return { status: 'none-chosen', leg, found: result.routes.length }
    legs.push({ route, snapKm: result.snapKm })
  }
  return { status: 'ok', legs }
}

export type TripPlan = { trip: Trip; plan: Plan; evaluation: Evaluation; gaps: Gap[] }

/** จัดจุดแวะและคำเตือน แยกจาก createTrip เพราะการหาจุดตามเส้นทางช้า ทำครั้งเดียวต่อเส้นทาง */
export function planTrip(trip: Trip): TripPlan {
  const plan = autoPlan(trip)
  return { trip, plan, evaluation: evaluate(trip, plan.stops), gaps: longGaps(trip) }
}
