import { length } from '@turf/length'
import { z } from 'zod'
import { fetchJson } from '../../../shared/http/fetch-json.ts'
import { createThrottle } from '../../../shared/http/throttle.ts'
import type { LngLat } from '../../../shared/geo/distance.ts'
import type { FindDistances, FindRoutes, RouteOption } from '../domain/route.ts'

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

const MAX_ROUTES = 2
/** OSRM เลื่อนจุดไปถนนใกล้สุดเงียบๆ ไม่ว่าไกลแค่ไหน จึงต้องปฏิเสธเอง */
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

const GAP_MS = 1000
type FinderOptions = {
  baseUrl: string
  fetcher?: typeof fetch
  /** หลายตัวที่เรียก server เดียวกันต้องใช้คิวเดียวกัน */
  wait?: ReturnType<typeof createThrottle>
}

const pathOf = (points: readonly LngLat[]) => points.map((p) => p.join(',')).join(';')

/**
 * ตัวหาเส้นทาง 1 ตัวต่อหน้าจอ เรียกครั้งใหม่จะยกเลิกครั้งเก่า (ServiceError 'aborted')
 * ผลเก่าจึงทับผลใหม่ไม่ได้ และเรียกห่างกันอย่างน้อย 1 วินาทีตามเงื่อนไขของ demo server
 */
export function createRouteFinder({ baseUrl, fetcher, wait = createThrottle(GAP_MS) }: FinderOptions) {
  let current = new AbortController()

  const find: FindRoutes = async (from, to) => {
    current.abort()
    const mine = new AbortController()
    current = mine
    await wait(mine.signal)
    const url = new URL(`/route/v1/driving/${pathOf([from, to])}`, baseUrl)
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

const cells = z.tuple([z.array(z.number().nullable())])
const tableSchema = z.object({ code: z.literal('Ok'), distances: cells, durations: cells })

/** OSRM Table เรียกครั้งเดียวได้ทุกจุด ครั้งใหม่ยกเลิกครั้งเก่าเหมือนตัวหาเส้นทาง */
export function createDistanceFinder({ baseUrl, fetcher, wait = createThrottle(GAP_MS) }: FinderOptions): FindDistances {
  let current = new AbortController()
  return async (from, to) => {
    current.abort()
    const mine = new AbortController()
    current = mine
    await wait(mine.signal)
    const url = new URL(`/table/v1/driving/${pathOf([from, ...to])}`, baseUrl)
    url.search = new URLSearchParams({ sources: '0', annotations: 'distance,duration' }).toString()
    const { distances, durations } = await fetchJson(url, tableSchema, { timeoutMs: 5000, signal: mine.signal, fetcher })
    return to.map((_, i) => {
      // ช่องแรกคือต้นทางเอง
      const meters = distances[0][i + 1] ?? null
      const seconds = durations[0][i + 1] ?? null
      return meters === null || seconds === null ? null : { km: meters / 1000, minutes: seconds / 60 }
    })
  }
}
