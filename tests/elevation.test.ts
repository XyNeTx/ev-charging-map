import { describe, expect, test, vi } from 'vitest'
import { createClimbFinder } from '../src/features/planning/application/route-climbs.ts'
import { sampleRoute, type FindElevations } from '../src/features/routing/domain/elevation.ts'
import { createElevationFinder } from '../src/features/routing/infrastructure/open-meteo.ts'
import type { LngLat } from '../src/shared/geo/distance.ts'
import { northRoute, reversed } from './builders.ts'

const baseUrl = 'https://height.test/v1/elevation'
const points = (count: number): LngLat[] => Array.from({ length: count }, (_, i) => [100, 14 + i / 1000])
const latitudes = (input: Parameters<typeof fetch>[0]) => (input instanceof URL ? (input.searchParams.get('latitude')?.split(',') ?? []) : [])
/** ความสูง = ละติจูด x 1000 ให้ตรวจลำดับได้ */
const server = () => vi.fn<typeof fetch>(async (input) => Response.json({ elevation: latitudes(input).map((lat) => Math.round(Number(lat) * 1000)) }))

describe('เลือกจุดถามความสูงตามเส้นทาง', () => {
  test.each([
    [0.5, 2],
    [50, 51],
    [149, 150],
    [1000, 150],
  ])('%d กม. ได้ %i จุด ห่างเท่ากัน', (km, count) => {
    const route = northRoute(Math.max(1, km))
    const samples = sampleRoute(km < 1 ? { ...route, distanceKm: km } : route)
    expect(samples).toHaveLength(count)
    expect(samples[0]?.km).toBe(0)
    expect(samples.at(-1)?.km).toBe(km)
  })
  test('พิกัดอยู่ตรง กม. ของตัวเอง และเส้นทางยาวศูนย์ไม่มีจุด', () => {
    const samples = sampleRoute(northRoute(700))
    const middle = samples[100]!
    expect(((middle.at[1] - 14) * Math.PI * 6371.0088) / 180).toBeCloseTo(middle.km, 3)
    expect(sampleRoute({ ...northRoute(1), distanceKm: 0 })).toEqual([])
  })
})

describe('Open-Meteo', () => {
  test('แบ่งไม่เกิน 100 พิกัดต่อครั้ง และเรียงลำดับเดิม', async () => {
    const fetcher = server()
    const heights = await createElevationFinder({ baseUrl, fetcher })(points(250))
    expect(fetcher.mock.calls.map(([input]) => latitudes(input).length)).toEqual([100, 100, 50])
    expect(heights).toEqual(points(250).map((p) => Math.round(p[1] * 1000)))
  })
  test('พลาดแล้วลองใหม่ครั้งเดียว ถูกจำกัดจำนวนครั้งไม่ลองซ้ำ', async () => {
    const flaky = server().mockResolvedValueOnce(new Response('', { status: 500 }))
    expect(await createElevationFinder({ baseUrl, fetcher: flaky })(points(3))).toHaveLength(3)
    const down = vi.fn<typeof fetch>(async () => new Response('', { status: 500 }))
    await expect(createElevationFinder({ baseUrl, fetcher: down })(points(3))).rejects.toMatchObject({ failure: 'http' })
    expect(down).toHaveBeenCalledTimes(2)
    const busy = vi.fn<typeof fetch>(async () => new Response('', { status: 429 }))
    await expect(createElevationFinder({ baseUrl, fetcher: busy })(points(3))).rejects.toMatchObject({ failure: 'rate-limited' })
    expect(busy).toHaveBeenCalledTimes(1)
  })
  test('จำนวนความสูงไม่ครบถือว่าใช้ไม่ได้', async () => {
    const short = vi.fn<typeof fetch>(async () => Response.json({ elevation: [1] }))
    await expect(createElevationFinder({ baseUrl, fetcher: short })(points(3))).rejects.toMatchObject({ failure: 'bad-response' })
  })
})

const slope: FindElevations = async (at) => at.map((p) => (p[1] - 14) * 5000)

describe('ช่วงไต่และลงของทริป', () => {
  const go = northRoute(20)
  const back = reversed(go)
  test('ขากลับคิดจากเส้นทางขากลับ และ กม. ต่อจากขาไป', async () => {
    const climbs = await createClimbFinder(slope)([go, back])
    expect(climbs.filter((c) => c.toKm <= 20.001).every((c) => c.climbM > 0 && c.descentM === 0)).toBe(true)
    expect(climbs.filter((c) => c.fromKm >= 19.999).every((c) => c.climbM === 0 && c.descentM > 0)).toBe(true)
    expect(climbs.at(-1)?.toKm).toBeCloseTo(40, 6)
  })
  test('เส้นทางเดิมไม่ถามซ้ำ แต่ถ้าพลาดถามใหม่ได้', async () => {
    const find = vi.fn<FindElevations>(slope).mockRejectedValueOnce(new Error('ล่ม'))
    const climbs = createClimbFinder(find)
    await expect(climbs([go])).rejects.toThrow('ล่ม')
    await climbs([go])
    await climbs([go, back])
    expect(find).toHaveBeenCalledTimes(3)
  })
})
