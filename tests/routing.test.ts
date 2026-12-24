import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { z } from 'zod'
import { placesFileSchema } from '../src/features/places/domain/schema.ts'
import type { LngLat } from '../src/shared/geo/distance.ts'
import { fetchJson } from '../src/shared/http/fetch-json.ts'
import { labelRoutes, routesVia, similarRoute } from '../src/features/routing/domain/label.ts'
import { createRouteFinder } from '../src/features/routing/infrastructure/osrm.ts'
import type { RouteOption } from '../src/features/routing/domain/route.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const reply = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }))
const baseUrl = 'https://osrm.test'
const A: LngLat = [100.5, 13.7]
const B: LngLat = [101.1, 16.4]

async function routesOf(fixture: string): Promise<RouteOption[]> {
  const r = await createRouteFinder({ baseUrl, fetcher: reply(read(`./fixtures/osrm/${fixture}.json`)) }).find(A, B)
  if (r.status !== 'ok') throw new Error(r.status)
  return r.routes
}

const { places } = placesFileSchema.parse(read('../data/places.json'))
const towns = places.filter((p) => p[3] === 'province').map(([name, , , , lat, lng]) => ({ name, at: [lng, lat] as const }))

describe('ทริปทดสอบในแผนหัวข้อ 2', () => {
  test.each([
    ['bangkok-phetchabun', 345],
    ['lopburi-phetchabun', 235],
  ])('%s ต่างจากแผนไม่เกิน 15%%', async (fixture, planned) => {
    const [first] = await routesOf(fixture)
    expect(Math.abs((first?.distanceKm ?? 0) - planned) / planned).toBeLessThan(0.15)
  })
})

describe('หาเส้นทาง', () => {
  test('เรียงสั้นไปยาว ไม่เกิน 2 เส้น และไม่มีช่วงเรือ', async () => {
    const routes = await routesOf('lopburi-phetchabun')
    expect(routes).toHaveLength(2)
    expect(routes[0]!.distanceKm).toBeLessThan(routes[1]!.distanceKm)
    expect(routes.flatMap((r) => r.ferries)).toEqual([])
  })
  test('ช่วงเรือไปเกาะสมุยราว 26 กม. และอยู่ในระยะทั้งหมด', async () => {
    const [route] = await routesOf('bangkok-samui-ferry')
    expect(route?.ferries).toHaveLength(1)
    const { fromKm = 0, toKm = 0 } = route?.ferries[0] ?? {}
    expect(toKm - fromKm).toBeCloseTo(26, 0)
    expect(fromKm).toBeGreaterThan(600)
    expect(toKm).toBeLessThan(route?.distanceKm ?? 0)
  })
  test('ต้นทางเดียวกับปลายทางไม่พัง', async () => {
    expect((await routesOf('same-point'))[0]).toMatchObject({ distanceKm: 0, ferries: [] })
  })
  test('ส่งพิกัดแบบ lng,lat', async () => {
    const fetcher = reply({ code: 'NoRoute' }, 400)
    expect(await createRouteFinder({ baseUrl, fetcher }).find(A, B)).toEqual({ status: 'no-route' })
    const url = fetcher.mock.calls[0]?.[0]
    expect(url instanceof URL && url.pathname).toBe('/route/v1/driving/100.5,13.7;101.1,16.4')
  })
  test('จุดที่ไกลถนนมากถูกปฏิเสธ ไม่ใช้เส้นทางที่ OSRM เลื่อนจุดเอง', async () => {
    const body = { code: 'Ok', routes: [{ geometry: { coordinates: [A, B] }, legs: [{ steps: [] }] }], waypoints: [{ distance: 12 }, { distance: 25_000 }] }
    expect(await createRouteFinder({ baseUrl, fetcher: reply(body) }).find(A, B)).toMatchObject({ status: 'too-far-from-road', snapKm: { to: 25 } })
  })
  test.each([
    [429, {}, 'rate-limited'],
    [500, {}, 'http'],
    [400, { code: 'InvalidQuery' }, 'bad-response'],
    [200, { code: 'Ok', routes: [] }, 'bad-response'],
  ])('HTTP %i → %s', async (status, body, failure) => {
    await expect(createRouteFinder({ baseUrl, fetcher: reply(body, status) }).find(A, B)).rejects.toMatchObject({ failure })
  })
  test('ข้อความ error ไม่มีพิกัดของผู้ใช้', async () => {
    const error: unknown = await createRouteFinder({ baseUrl, fetcher: reply({}, 500) }).find(A, B).catch((e: unknown) => e)
    expect(String(error)).not.toContain('13.7')
  })
})

/** server ที่ตอบช้า และหยุดเมื่อถูกยกเลิกเหมือน fetch จริง */
const slow = (ms: number) =>
  vi.fn<typeof fetch>(
    (_, init) =>
      new Promise((resolve, reject) => {
        setTimeout(() => resolve(Response.json({ code: 'NoRoute' }, { status: 400 })), ms)
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }),
  )

describe('เรียกซ้อนกัน', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  test('ครั้งใหม่ยกเลิกครั้งเก่า ผลเก่าทับผลใหม่ไม่ได้', async () => {
    const finder = createRouteFinder({ baseUrl, fetcher: slow(3000) })
    const old = expect(finder.find(A, B)).rejects.toMatchObject({ failure: 'aborted' })
    await vi.advanceTimersByTimeAsync(500)
    const latest = finder.find(B, A)
    await vi.advanceTimersByTimeAsync(5000)
    await old
    expect(await latest).toEqual({ status: 'no-route' })
  })
  test('เรียกห่างกันอย่างน้อย 1 วินาที และครั้งที่ถูกยกเลิกระหว่างรอไม่ถูกส่ง', async () => {
    const fetcher = slow(10)
    const finder = createRouteFinder({ baseUrl, fetcher })
    await Promise.all([finder.find(A, B), vi.advanceTimersByTimeAsync(20)])
    const skipped = expect(finder.find(A, B)).rejects.toMatchObject({ failure: 'aborted' })
    const last = finder.find(B, A)
    await skipped
    await vi.advanceTimersByTimeAsync(900)
    expect(fetcher).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(200)
    await last
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})

test('server ไม่ตอบ → timeout แยกจากการยกเลิก', async () => {
  await expect(fetchJson(new URL(baseUrl), z.unknown(), { timeoutMs: 20, fetcher: slow(5000) })).rejects.toMatchObject({ failure: 'timeout' })
})

describe('ตั้งชื่อเส้นทาง', () => {
  test('เส้นเดียวใช้เมืองที่ผ่าน', async () => {
    expect(labelRoutes(await routesOf('bangkok-phetchabun'), towns)).toEqual(['ผ่านสระบุรี'])
  })
  test('ไม่มีเมืองที่แยกได้ใช้ชื่อสำรอง และชื่อไม่ซ้ำกัน', async () => {
    const routes = await routesOf('lopburi-phetchabun')
    expect(new Set(labelRoutes(routes, towns)).size).toBe(2)
    expect(labelRoutes(routes, [])).toEqual(['ทางสั้นที่สุด', 'อีกทางหนึ่ง'])
    expect(labelRoutes(routes.slice(0, 1), [])).toEqual(['เส้นทางเดียวที่พบ'])
  })
})

test('ผ่านเมืองที่ระบุ: เหลือเฉพาะเส้นที่ผ่านใกล้ชัยบาดาล', async () => {
  const routes = await routesOf('lopburi-phetchabun')
  expect(routesVia(routes, [101.058, 15.095])).toEqual([routes[0]])
  expect(routesVia(routes, [98.98, 18.79])).toEqual([])
})

test('ขากลับเลือกเส้นที่ไปทางเดียวกับขาไป แม้ไม่ใช่เส้นสั้นสุด', async () => {
  const [go, back] = await Promise.all([routesOf('lopburi-phetchabun'), routesOf('phetchabun-lopburi')])
  expect(go.map((r) => similarRoute(back, r))).toEqual(back)
})
