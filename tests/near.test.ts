import { describe, expect, test, vi } from 'vitest'
import { createNearFinder, nearestStations, operatorsNear } from '../src/features/planning/application/near.ts'
import { NO_FILTER } from '../src/features/planning/application/plan-view.ts'
import { driveText } from '../src/features/planning/ui/point-text.ts'
import { sampleRoute } from '../src/features/routing/domain/elevation.ts'
import { createDistanceFinder, createRouteFinder } from '../src/features/routing/infrastructure/osrm.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { Station } from '../src/features/stations/domain/schema.ts'
import type { LngLat } from '../src/shared/geo/distance.ts'
import { createThrottle } from '../src/shared/http/throttle.ts'
import { beside, northRoute, station } from './builders.ts'

const HERE: LngLat = [100, 14]
const at = (km: number, over: Partial<Station> = {}) => station({ id: `k${km}`, ...beside(km), ...over })
const merged = (...stations: Station[]) => mergeStations(stations, [], new Set())
const keys = (list: readonly { key: string }[]) => list.map((s) => s.key)
const reply = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }))
const baseUrl = 'https://osrm.test'

describe('คัดจุดใกล้ฉัน', () => {
  const list = merged(at(30), at(10), at(20, { chargers: [] }), at(5, { access: 'restricted' }), at(40, { operator: 'EA' }))
  test('ใกล้สุดก่อน เฉพาะจุดที่รถใช้ได้ และรวมจุดที่ไม่รู้หัวเมื่อขอ', () => {
    expect(keys(nearestStations(list, HERE, 'CCS2', NO_FILTER, false))).toEqual(['k10', 'k30', 'k40'])
    expect(keys(nearestStations(list, HERE, 'CCS2', NO_FILTER, true))).toEqual(['k10', 'k20', 'k30', 'k40'])
  })
  test('กรองก่อนแล้วค่อยตัดเหลือ 15 จุด', () => {
    const many = merged(...Array.from({ length: 20 }, (_, i) => at(i + 1)), at(50, { operator: 'EA' }))
    expect(nearestStations(many, HERE, 'CCS2', NO_FILTER, false)).toHaveLength(15)
    expect(keys(nearestStations(many, HERE, 'CCS2', { ...NO_FILTER, operator: 'EA' }, false))).toEqual(['k50'])
  })
  test('ผู้ให้บริการให้เลือกเฉพาะเจ้าที่อยู่ในระยะ 100 กม.', () => {
    expect(operatorsNear(merged(at(10, { operator: 'ก' }), at(20, { operator: 'ก' }), at(150, { operator: 'ข' })), HERE, 'CCS2', false)).toEqual(['ก'])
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
  expect([{ km: 12.44, minutes: 18.4 }, { km: 80, minutes: 60 }, { km: 90, minutes: 65 }, { km: 0.2, minutes: 0.1 }, { km: 5.5, minutes: null }].map(driveText)).toEqual(['12.4 กม. ขับราว 18 นาที', '80.0 กม. ขับราว 1 ชม.', '90.0 กม. ขับราว 1 ชม. 5 นาที', '0.2 กม. ขับราว 1 นาที', 'ประมาณ 5.5 กม.'])
})

test('ความสูงของจุดใกล้ฉันไม่เกิน 100 พิกัด', () => {
  expect(sampleRoute(northRoute(300), 100)).toHaveLength(100)
})
