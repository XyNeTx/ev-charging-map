import { describe, expect, test, vi } from 'vitest'
import { createNearFinder, nearestStations, reachFrom } from '../src/features/planning/application/near.ts'
import { driveText } from '../src/features/planning/ui/point-text.ts'
import { sampleRoute } from '../src/features/routing/domain/elevation.ts'
import { createDistanceFinder, createRouteFinder } from '../src/features/routing/infrastructure/osrm.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { Station } from '../src/features/stations/domain/schema.ts'
import { circleAround, distanceKm, type LngLat } from '../src/shared/geo/distance.ts'
import { createThrottle } from '../src/shared/http/throttle.ts'
import { beside, northRoute, osmStation, station } from './builders.ts'

const HERE: LngLat = [100, 14]
const at = (km: number, over: Partial<Station> = {}) => station({ id: `k${km}`, ...beside(km), ...over })
const merged = (...stations: Station[]) => mergeStations(stations, [], new Set())
const keys = (list: readonly { key: string }[]) => list.map((s) => s.key)
const reply = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }))
const baseUrl = 'https://osrm.test'

describe('คัดจุดใกล้ฉัน', () => {
  test('ใกล้สุดก่อน ไม่เกิน 15 จุด', () => {
    expect(keys(nearestStations(merged(at(30), at(10), at(40)), HERE))).toEqual(['k10', 'k30', 'k40'])
    expect(nearestStations(merged(...Array.from({ length: 20 }, (_, i) => at(i + 1))), HERE)).toHaveLength(15)
  })
})

describe('แบตไปได้ถึงไหน', () => {
  const battery = { startPercent: 35, reservePercent: 15, kmPerPercent: 4 }
  const list = merged(at(10), at(60), at(61, { chargers: [] }), at(63))
  test('ระยะขับ 80 กม. เท่ากับเส้นตรงราว 61.5 กม. และนับเฉพาะจุดในนั้น', () => {
    const reach = reachFrom(HERE, list, 'CCS2', battery)
    expect(reach).toMatchObject({ at: HERE, km: 80, usable: 2 })
    expect(keys(reach.inside)).toEqual(['k10', 'k60', 'k61'])
    expect(reach.radiusKm).toBeCloseTo(61.5, 1)
  })
  test('จุดที่ยังไม่ยืนยันไม่นับว่าใช้กับรถได้', () => {
    const unsure = mergeStations([], [osmStation({ ...beside(10), chargers: [{ type: 'DC', connector: 'CCS2', kw: null, count: 1 }] })], new Set())
    expect(reachFrom(HERE, unsure, 'CCS2', battery)).toMatchObject({ usable: 0, inside: [{ key: 'node/1' }] })
  })
  test('แบตเหลือไม่เกินที่อยากเผื่อไว้ ไปไหนไม่ได้โดยไม่ต่ำกว่านั้น', () => {
    expect(reachFrom(HERE, list, 'CCS2', { ...battery, startPercent: 12 })).toMatchObject({ km: 0, radiusKm: 0, inside: [] })
  })
  test('วงบนแผนที่ห่างจากจุดกลางเท่ากันทุกทิศ เริ่มที่ทิศใต้ และปิดรูป', () => {
    const ring = circleAround(HERE, 62)
    expect(Math.max(...ring.map((p) => Math.abs(distanceKm(HERE, p) - 62)))).toBeLessThan(0.01)
    expect(ring[0]).toEqual(ring.at(-1))
    expect(ring[0]![1]).toBeLessThan(HERE[1])
  })
})

describe('ระยะขับจริง', () => {
  const list = merged(at(10), at(20), at(30))
  test('เรียงตามระยะขับ ไม่ใช่เส้นตรง และตัดจุดที่ไม่มีทางไป', async () => {
    const near = await createNearFinder(async () => [{ km: 45, minutes: 50 }, { km: 25, minutes: 20 }, null])(HERE, list)
    expect(near.estimated).toBe(false)
    expect(near.list.map((n) => [n.station.key, n.km, n.minutes])).toEqual([
      ['k20', 25, 20],
      ['k10', 45, 50],
    ])
  })
  test.each([429, 500])('HTTP %i → ใช้เส้นตรง x 1.3 และบอกว่าเป็นค่าประมาณ', async (status) => {
    const near = await createNearFinder(createDistanceFinder({ baseUrl, fetcher: reply({}, status) }))(HERE, list)
    expect(near.estimated).toBe(true)
    expect(near.list.map((n) => [Math.round(n.km), n.minutes])).toEqual([
      [13, null],
      [26, null],
      [39, null],
    ])
  })
  test('server ไม่ตอบใน 5 วินาที → ใช้ค่าประมาณ', async () => {
    vi.useFakeTimers()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const control = new AbortController()
      setTimeout(() => control.abort(new DOMException('timeout', 'TimeoutError')), ms)
      return control.signal
    })
    const never = vi.fn<typeof fetch>((_, init) => new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))))
    const near = createNearFinder(createDistanceFinder({ baseUrl, fetcher: never }))(HERE, list)
    await vi.advanceTimersByTimeAsync(5001)
    expect((await near).estimated).toBe(true)
    timeout.mockRestore()
    vi.useRealTimers()
  })
  test('ถามทุกจุดในครั้งเดียว และตัดช่องของต้นทางออก', async () => {
    const fetcher = reply({ code: 'Ok', distances: [[0, 4474, null]], durations: [[0, 290.6, null]] })
    const found = await createDistanceFinder({ baseUrl, fetcher })(HERE, [[100.5, 14.5], [101, 15]])
    expect(found[0]?.km).toBe(4.474)
    expect(found[0]?.minutes).toBeCloseTo(4.84, 2)
    expect(found[1]).toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(1)
    const url = fetcher.mock.calls[0]?.[0]
    expect(url instanceof URL && [url.pathname, url.searchParams.get('sources')]).toEqual(['/table/v1/driving/100,14;100.5,14.5;101,15', '0'])
  })
  test('ใช้คิวเดียวกับการหาเส้นทาง ห่างกันอย่างน้อย 1 วินาที', async () => {
    vi.useFakeTimers()
    const fetcher = reply({ code: 'NoRoute' }, 400)
    const osrm = { baseUrl, fetcher, wait: createThrottle(1000) }
    const route = createRouteFinder(osrm).find(HERE, [101, 15])
    const near = createNearFinder(createDistanceFinder(osrm))(HERE, list)
    await vi.advanceTimersByTimeAsync(900)
    expect(fetcher).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(200)
    await Promise.all([route, near])
    expect(fetcher).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })
})

test('ข้อความระยะและเวลา', () => {
  expect([{ km: 12.44, minutes: 18.4 }, { km: 80, minutes: 60 }, { km: 90, minutes: 65 }, { km: 0.2, minutes: 0.1 }, { km: 5.5, minutes: null }].map((d) => driveText(d, d.minutes === null))).toEqual(['12.4 กม. ขับราว 18 นาที', '80.0 กม. ขับราว 1 ชม.', '90.0 กม. ขับราว 1 ชม. 5 นาที', '0.2 กม. ขับราว 1 นาที', 'ประมาณ 5.5 กม.'])
  expect(driveText({ km: 5.5, minutes: null }, false)).toBe('5.5 กม.')
})

test('ความสูงของจุดใกล้ฉันไม่เกิน 100 พิกัด', () => {
  expect(sampleRoute(northRoute(300), 100)).toHaveLength(100)
})
