import { distanceKm, type LngLat } from '../../../shared/geo/distance.ts'
import type { RouteOption } from '../infrastructure/osrm.ts'

export type Town = { name: string; at: LngLat }

const PASSES_KM = 8
const APART_KM = 15

const gapTo = (at: LngLat, line: readonly LngLat[]) => line.reduce((min, p) => Math.min(min, distanceKm(at, p)), Infinity)

/** ชื่อ "ผ่านสระบุรี" จากเมืองที่เส้นนี้ผ่านแต่อีกเส้นไม่ผ่าน เลือกเมืองที่ห่างอีกเส้นที่สุด */
export function labelRoutes(routes: readonly RouteOption[], towns: readonly Town[]): string[] {
  return routes.map((route, i) => {
    const others = routes.filter((_, j) => j !== i)
    const start = route.geometry[0]
    const end = route.geometry.at(-1)
    const ends = [start, end].filter((p) => p !== undefined)
    let best: { name: string; gap: number } | null = null
    for (const { name, at } of towns) {
      const gap = Math.min(gapTo(at, ends), ...others.map((o) => gapTo(at, o.geometry)))
      if (gap > APART_KM && gap > (best?.gap ?? 0) && gapTo(at, route.geometry) <= PASSES_KM) best = { name, gap }
    }
    return best ? `ผ่าน${best.name}` : i === 0 ? 'ทางสั้นที่สุด' : 'อีกทางหนึ่ง'
  })
}

/** เส้นทางที่ผ่านใกล้เมืองนั้น โดยไม่บังคับขับเข้ากลางเมือง */
export const routesVia = (routes: readonly RouteOption[], at: LngLat) => routes.filter((r) => gapTo(at, r.geometry) <= PASSES_KM)
