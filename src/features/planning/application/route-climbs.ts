import { sampleRoute, type FindElevations } from '../../routing/domain/elevation.ts'
import type { RouteOption } from '../../routing/domain/route.ts'
import { climbsOf, type Climb } from '../domain/climb.ts'

/** ช่วงไต่และลงตลอดทริป แต่ละขาคิดจากเส้นทางของขานั้นเอง */
export type FindClimbs = (legs: readonly RouteOption[]) => Promise<Climb[]>

/** เก็บความสูงของเส้นทางที่เคยถามไว้ สลับเส้นทางหรือไป-กลับไปมาจึงไม่เรียกซ้ำ */
export function createClimbFinder(findElevations: FindElevations, maxPoints?: number): FindClimbs {
  const known = new WeakMap<RouteOption, Promise<{ km: number; m: number }[]>>()

  async function ask(leg: RouteOption) {
    const samples = sampleRoute(leg, maxPoints)
    const heights = await findElevations(samples.map((s) => s.at))
    return samples.map(({ km }, i) => ({ km, m: heights[i] ?? 0 }))
  }

  async function heightsOf(leg: RouteOption) {
    const asked = known.get(leg) ?? ask(leg)
    known.set(leg, asked)
    try {
      return await asked
    } catch (error) {
      known.delete(leg)
      throw error
    }
  }

  return async (legs) => {
    const heights = await Promise.all(legs.map(heightsOf))
    let startKm = 0
    return legs.flatMap((leg, i) => {
      const climbs = climbsOf(heights[i] ?? [], startKm)
      startKm += leg.distanceKm
      return climbs
    })
  }
}
