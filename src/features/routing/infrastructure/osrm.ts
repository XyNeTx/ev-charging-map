import { length } from '@turf/length'
import { z } from 'zod'
import type { LngLat } from '../../../shared/geo/distance.ts'
import { fetchJson } from '../../../shared/http/fetch-json.ts'
import { createThrottle } from '../../../shared/http/throttle.ts'

const position = z.tuple([z.number(), z.number()])
const okSchema = z.object({
  code: z.literal('Ok'),
  routes: z
    .array(
      z.object({
        geometry: z.object({ coordinates: z.array(position).min(2) }),
        legs: z.array(z.object({ steps: z.array(z.object({ mode: z.string(), distance: z.number().nonnegative() })) })),
      }),
    )
    .min(1),
  /** distance = ระยะจากจุดที่ปักถึงถนน (เมตร) */
  waypoints: z.tuple([z.object({ distance: z.number() }), z.object({ distance: z.number() })]),
})
const responseSchema = z.union([okSchema, z.object({ code: z.enum(['NoRoute', 'NoSegment']) })])

export type RouteOption = {
  geometry: LngLat[]
  /** ระยะตาม geometry รวมช่วงเรือ */
  distanceKm: number
  /** ช่วงบนเรือ นับเป็น กม. จากต้นทาง ไม่คิดแบต */
  ferries: { fromKm: number; toKm: number }[]
}

export type RouteResult =
  | { status: 'ok'; routes: RouteOption[]; snapKm: { from: number; to: number } }
  | { status: 'no-route' }
  /** จุดที่ปักไกลถนนเกินไป OSRM จะเลื่อนไปถนนใกล้สุดเงียบๆ ไม่ว่าไกลแค่ไหน จึงต้องปฏิเสธเอง */
  | { status: 'too-far-from-road'; snapKm: { from: number; to: number } }

const MAX_ROUTES = 2
const MAX_SNAP_KM = 20

function toOption({ geometry, legs }: z.infer<typeof okSchema>['routes'][number]): RouteOption {
  const { coordinates } = geometry
  const distanceKm = length({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }, { units: 'kilometers' })
  const steps = legs.flatMap((l) => l.steps)
  const total = steps.reduce((sum, s) => sum + s.distance, 0)
  // ระยะของ OSRM กับของ Turf ต่างกันเล็กน้อย จึงเทียบเป็นสัดส่วนเพื่อให้ตรงกับ กม. ที่เราใช้
  const scale = total > 0 ? distanceKm / total : 0
  const ferries: RouteOption['ferries'] = []
  let at = 0
  for (const s of steps) {
    const next = at + s.distance * scale
    if (s.mode === 'ferry' && next > at) ferries.push({ fromKm: at, toKm: next })
    at = next
  }
  return { geometry: coordinates, distanceKm, ferries }
}

type FinderOptions = { baseUrl: string; fetcher?: typeof fetch; gapMs?: number }

/**
 * ตัวหาเส้นทาง 1 ตัวต่อหน้าจอ เรียกครั้งใหม่จะยกเลิกครั้งเก่า (ServiceError 'aborted')
 * ผลเก่าจึงทับผลใหม่ไม่ได้ และเรียกห่างกันอย่างน้อย 1 วินาทีตามเงื่อนไขของ demo server
 */
export function createRouteFinder({ baseUrl, fetcher, gapMs = 1000 }: FinderOptions) {
  const wait = createThrottle(gapMs)
  let current = new AbortController()

  async function find(from: LngLat, to: LngLat): Promise<RouteResult> {
    current.abort()
    const mine = new AbortController()
    current = mine
    await wait(mine.signal)
    const url = new URL(`/route/v1/driving/${from.join(',')};${to.join(',')}`, baseUrl)
    url.search = new URLSearchParams({ overview: 'full', geometries: 'geojson', alternatives: 'true', steps: 'true' }).toString()
    // OSRM ตอบ 400 พร้อม code เมื่อหาเส้นทางไม่ได้
    const data = await fetchJson(url, responseSchema, { timeoutMs: 10_000, signal: mine.signal, fetcher, allowStatus: [400] })
    if (data.code !== 'Ok') return { status: 'no-route' }
    const snapKm = { from: data.waypoints[0].distance / 1000, to: data.waypoints[1].distance / 1000 }
    if (Math.max(snapKm.from, snapKm.to) > MAX_SNAP_KM) return { status: 'too-far-from-road', snapKm }
    return {
      status: 'ok',
      routes: data.routes.map(toOption).toSorted((a, b) => a.distanceKm - b.distanceKm).slice(0, MAX_ROUTES),
      snapKm,
    }
  }
  return { find, cancel: () => current.abort() }
}
