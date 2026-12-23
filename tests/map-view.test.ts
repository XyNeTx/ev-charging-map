import { describe, expect, test } from 'vitest'
import { routeParts, stationDots, stopPins } from '../src/features/planning/application/map-view.ts'
import { createTrip, type Stop, type Trip } from '../src/features/planning/domain/trip.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import { boundsOf, createTrack, pointAtKm, sliceTrack } from '../src/shared/geo/track.ts'
import { beside, northRoute, osmStation, reversed, station } from './builders.ts'

const go = northRoute(300)
const at = (km: number) => station({ id: `k${km}`, ...beside(km) })
const make = (startPercent: number, legs = [go]): Trip =>
  createTrip(legs, mergeStations([at(100), at(200), { ...at(250), status: 'unavailable' }], [osmStation(beside(150))], new Set()), { startPercent, reservePercent: 15, kmPerPercent: 4, dcConnector: 'CCS2', now: new Date('2026-12-23T00:00:00Z') })
const stop = (t: Trip, key: string, leg = 0): Stop => {
  const point = t.points.find((p) => p.station.key === key && p.leg === leg)
  if (!point) throw new Error(key)
  return { point, chargeTo: 80 }
}
const rounded = (parts: ReturnType<typeof routeParts>) => parts.map((p) => [p.kind, Math.round(p.fromKm), Math.round(p.toKm)])

describe('สีของเส้นทางตามแบต', () => {
  test('แบตพอทั้งเส้น', () => {
    expect(rounded(routeParts(make(100), [], false))).toEqual([['route', 0, 300]])
  })
  test('ต่ำกว่าสำรองเป็น low แล้วกลับเป็นปกติหลังชาร์จ', () => {
    const t = make(35)
    expect(rounded(routeParts(t, [], false))).toEqual([['route', 0, 80], ['low', 80, 300]])
    expect(rounded(routeParts(t, [stop(t, 'k100')], false))).toEqual([['route', 0, 80], ['low', 80, 100], ['route', 100, 300]])
  })
  test('ไม่พบจุดให้แวะเป็น after และไปไม่ถึงจุดก่อนหน้าไม่มีช่วงปกติ', () => {
    const t = make(35)
    expect(rounded(routeParts(t, [], true))).toEqual([['route', 0, 80], ['after', 80, 300]])
    expect(rounded(routeParts(t, [stop(t, 'k200')], false))).toEqual([['route', 0, 80], ['low', 80, 200], ['low', 200, 300]])
  })
})

describe('หมุดบนแผนที่', () => {
  const both = make(100, [go, reversed(go)])
  test('แวะที่เดิมสองขารวมเป็นหมุดเดียว', () => {
    const pins = stopPins([stop(both, 'k100'), stop(both, 'node/1'), stop(both, 'k100', 1)])
    expect(pins.map((p) => [p.key, p.numbers, p.verified])).toEqual([['k100', [1, 3], true], ['node/1', [2], false]])
  })
  test('จุดอื่นเฉพาะที่รถใช้ได้และไม่ซ้ำ', () => {
    expect(stationDots(both, [stop(both, 'k100')]).map((d) => d.verified)).toEqual([false, true])
  })
})

describe('ตัดเส้นทางตาม กม.', () => {
  const track = createTrack([go.geometry, reversed(go).geometry])
  test('ปลายที่ตัดอยู่ตรง กม. และช่วงที่ข้ามขาได้สองเส้น', () => {
    expect(track.totalKm).toBeCloseTo(600, 3)
    const [part] = sliceTrack(track, 10.5, 12.25)
    expect(part).toHaveLength(4)
    expect(createTrack([part!]).totalKm).toBeCloseTo(1.75, 6)
    expect(sliceTrack(track, 290, 310).map((l) => Math.round(createTrack([l]).totalKm))).toEqual([10, 10])
    expect(createTrack(sliceTrack(track, 20.2, 20.7)).totalKm).toBeCloseTo(0.5, 6)
  })
  test('จุดที่ กม. และกรอบ', () => {
    expect(pointAtKm(track, 0)?.[1]).toBeCloseTo(14, 6)
    expect(pointAtKm(track, 450)?.[1]).toBeCloseTo(beside(150).lat, 6)
    expect(boundsOf([[1, 5], [3, 2]])).toEqual([1, 2, 3, 5])
    expect(boundsOf([])).toBeNull()
  })
})
