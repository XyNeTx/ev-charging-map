import { distanceKm, type LngLat } from '../../../shared/geo/distance.ts'
import type { RouteOption } from './route.ts'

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
    return best ? `ผ่าน${best.name}` : others.length === 0 ? 'เส้นทางเดียวที่พบ' : i === 0 ? 'ทางสั้นที่สุด' : 'อีกทางหนึ่ง'
  })
}

/** จุดบนเส้นที่ห่างเส้นอื่นที่สุด ใช้วางป้ายชื่อ มีเส้นเดียวใช้กลางทาง */
export function apartAt({ geometry }: RouteOption, others: readonly RouteOption[]): LngLat {
  const step = Math.max(1, Math.floor(geometry.length / SAMPLES))
  const middle = geometry[Math.floor(geometry.length / 2)] ?? [0, 0]
  let best = { at: middle, gap: 0 }
  for (let i = 0; i < geometry.length; i += step) {
    const at = geometry[i] ?? middle
    const gap = Math.min(...others.map((o) => gapTo(at, o.geometry)))
    if (others.length > 0 && gap > best.gap) best = { at, gap }
  }
  return best.at
}

/** เส้นทางที่ผ่านใกล้เมืองนั้น โดยไม่บังคับขับเข้ากลางเมือง */
export const routesVia = (routes: readonly RouteOption[], at: LngLat) => routes.filter((r) => gapTo(at, r.geometry) <= PASSES_KM)

const SAMPLES = 20

/** เส้นที่ใกล้เคียง target ที่สุด ใช้เลือกขากลับให้ไปทางเดียวกับขาไปที่ผู้ใช้เลือก */
export function similarRoute(routes: readonly RouteOption[], target: RouteOption): RouteOption | undefined {
  const step = Math.max(1, Math.floor(target.geometry.length / SAMPLES))
  const samples = target.geometry.filter((_, i) => i % step === 0)
  const apart = (r: RouteOption) => samples.reduce((sum, p) => sum + gapTo(p, r.geometry), 0)
  return routes.map((route) => ({ route, apart: apart(route) })).toSorted((a, b) => a.apart - b.apart)[0]?.route
}
