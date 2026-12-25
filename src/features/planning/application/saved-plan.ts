import { z } from 'zod'
import { shiftClimbs, type Climb } from '../domain/climb.ts'
import type { Stop, Trip } from '../domain/trip.ts'
import { placeSchema, type Place } from '../../places/domain/schema.ts'
import type { FindRoutes, RouteOption, RouteResult } from '../../routing/domain/route.ts'
import type { LngLat } from '../../../shared/geo/distance.ts'
import { findPoint, stopRefSchema, toRefs, type StopRef } from './plan-edit.ts'
import type { FindClimbs } from './route-climbs.ts'
import { isGps, tripFormSchema, type TripForm } from './trip-form.ts'

export const MAX_SAVED_PLANS = 5

const km = z.number().nonnegative()
const climbSchema = z.strictObject({ fromKm: km, toKm: km, climbM: km, descentM: km })
const waySchema = z.strictObject({
  /** climbs null = ไม่รู้การขึ้นลงเขาของเส้นนี้ กม. นับจากต้นเส้นทาง */
  options: z.array(z.strictObject({ geometry: z.array(z.tuple([z.number(), z.number()])).min(2), distanceKm: km, ferries: z.array(z.strictObject({ fromKm: km, toKm: km })), climbs: z.array(climbSchema).nullable() })).min(1),
  snapKm: z.strictObject({ from: km, to: km }),
})

/** แผนที่ผู้ใช้กดเก็บไว้ในเครื่อง มีต้นทางและปลายทางอยู่ด้วย */
export const savedPlanSchema = z.strictObject({
  /** ทริปเดิมได้ id เดิม เก็บซ้ำจึงทับของเดิม */
  id: z.string(),
  savedAt: z.iso.datetime(),
  form: tripFormSchema.extend({ from: placeSchema, to: placeSchema }),
  out: waySchema,
  back: waySchema.nullable(),
  /** ชื่อไว้บอกผู้ใช้เมื่อจุดหายไป */
  stops: z.array(stopRefSchema.extend({ name: z.string() })).max(50),
})
export type SavedPlan = z.infer<typeof savedPlanSchema>
type Way = SavedPlan['out']
type Found = Extract<RouteResult, { status: 'ok' }>
type Ends = TripForm & { from: Place; to: Place }

export const planId = ({ from, to, round }: Pick<Ends, 'from' | 'to' | 'round'>) => JSON.stringify([from.at, to.at, round])

/** ตอนเปิดแผนอาจไม่ได้อยู่ตรงนั้นแล้ว จึงไม่เรียกว่าตำแหน่งของฉัน */
const keptPlace = ({ name, detail, at, ...rest }: Place): Place => ({ name: isGps({ name, detail, at, ...rest }) ? 'ตำแหน่งตอนเก็บแผน' : name, detail, at })

type Input = {
  form: Ends
  out: Found
  back: Found | null
  /** เส้นทางที่ใช้อยู่ และการขึ้นลงเขาของแต่ละขา */
  legs: readonly RouteOption[]
  climbs: readonly (readonly Climb[] | null)[]
  stops: readonly Stop[]
  now: Date
}

export function savedPlanOf({ form, out, back, legs, climbs, stops, now }: Input): SavedPlan {
  const way = ({ routes, snapKm }: Found): Way => ({
    options: routes.map((route) => ({
      geometry: route.geometry.map(([lng, lat]) => [lng, lat]),
      distanceKm: route.distanceKm,
      ferries: route.ferries,
      climbs: climbs[legs.indexOf(route)]?.map((c) => ({ ...c })) ?? null,
    })),
    snapKm,
  })
  const refs = toRefs(stops)
  return {
    id: planId(form),
    savedAt: now.toISOString(),
    form: { ...form, from: keptPlace(form.from), to: keptPlace(form.to) },
    out: way(out),
    back: back && way(back),
    stops: refs.map((ref, i) => ({ ...ref, name: stops[i]?.point.station.name ?? 'จุดชาร์จไม่มีชื่อ' })),
  }
}

/** ชื่อจุดแวะที่ปิดหรือไม่อยู่ในข้อมูลแล้ว */
export const lostStops = (trip: Trip, stops: SavedPlan['stops']): string[] => stops.filter((ref) => !findPoint(trip, ref)).map((s) => s.name)

export const refsOf = ({ stops }: SavedPlan): StopRef[] => stops.map(({ key, leg, chargeTo }) => ({ key, leg, chargeTo }))

const sameSpot = (a: LngLat, b: LngLat) => a[0] === b[0] && a[1] === b[1]

/**
 * ตัวหาเส้นทางที่ใช้แผนในเครื่องได้ แผนที่ผู้ใช้เปิดเองใช้เส้นทางที่เก็บเลย
 * นอกนั้นถามเน็ตก่อน เพื่อให้ได้เส้นทางล่าสุด ไม่ได้จึงใช้ของที่เก็บ
 */
export function withSavedRoutes(readSaved: () => Promise<readonly SavedPlan[]>, findRoutes: FindRoutes, findClimbs: FindClimbs) {
  const opened = new Map<string, SavedPlan>()
  const known = new WeakMap<RouteOption, readonly Climb[]>()

  function routesOf(plans: Iterable<SavedPlan>, from: LngLat, to: LngLat): Found | null {
    for (const { form, out, back } of plans) {
      const way = sameSpot(form.from.at, from) && sameSpot(form.to.at, to) ? out : sameSpot(form.to.at, from) && sameSpot(form.from.at, to) ? back : null
      if (!way) continue
      const routes = way.options.map(({ climbs, ...route }) => {
        if (climbs) known.set(route, climbs)
        return route
      })
      return { status: 'ok', routes, snapKm: way.snapKm }
    }
    return null
  }

  return {
    use: (plan: SavedPlan) => void opened.set(plan.id, plan),
    findRoutes: (async (from, to) => {
      const chosen = routesOf(opened.values(), from, to)
      if (chosen) return chosen
      try {
        return await findRoutes(from, to)
      } catch (error) {
        const kept = routesOf(await readSaved().catch(() => []), from, to)
        if (!kept) throw error
        return kept
      }
    }) satisfies FindRoutes,
    findClimbs: (async (legs) => {
      const parts = legs.map((leg) => known.get(leg))
      if (parts.includes(undefined)) return findClimbs(legs)
      let startKm = 0
      return legs.flatMap((leg, i) => {
        const shifted = shiftClimbs(parts[i] ?? [], startKm)
        startKm += leg.distanceKm
        return shifted
      })
    }) satisfies FindClimbs,
  }
}
