import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import { replanRest } from '../src/features/planning/application/plan-edit.ts'
import { routeParts } from '../src/features/planning/application/map-view.ts'
import { autoPlan } from '../src/features/planning/domain/auto-plan.ts'
import { driveStretches } from '../src/features/planning/domain/battery.ts'
import { climbsOf, type Climb } from '../src/features/planning/domain/climb.ts'
import { nextIfUnavailable } from '../src/features/planning/domain/fallback.ts'
import { createTrip, drive, evaluate, kmAtPercent, type Trip } from '../src/features/planning/domain/trip.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import { beside, northRoute, reversed, station } from './builders.ts'

const { settings, elevation } = z
  .object({
    settings: z.object({ kmPerPercent: z.number(), climbPercentPer100m: z.number(), descentPercentPer100m: z.number() }),
    elevation: z.array(z.strictObject({ name: z.string(), start: z.number(), segments: z.array(z.strictObject({ km: z.number(), climbM: z.number(), descentM: z.number() })), arrive: z.number() })).min(1),
  })
  .parse(JSON.parse(readFileSync(new URL('./expected-battery.json', import.meta.url), 'utf8')))

test.each(elevation)('expected-battery: $name', ({ start, segments, arrive }) => {
  expect(driveStretches(start, segments, settings).percent).toBeCloseTo(arrive, 9)
})

const at = (...m: number[]) => m.map((height, km) => ({ km, m: height }))
const sum = (climbs: readonly Climb[]) => [climbs.reduce((m, c) => m + c.climbM, 0), climbs.reduce((m, c) => m + c.descentM, 0)]

describe('ช่วงไต่และลงจากความสูง', () => {
  test('ขึ้นแล้วลงแยกตามลำดับ และเริ่มนับจาก กม. ของขา', () => {
    const climbs = climbsOf(at(100, 300, 500, 200), 50)
    expect(climbs).toEqual([
      { fromKm: 50, toKm: 51, climbM: 200, descentM: 0 },
      { fromKm: 51, toKm: 52, climbM: 200, descentM: 0 },
      { fromKm: 52, toKm: 53, climbM: 0, descentM: 300 },
    ])
  })
  test('เปลี่ยนสะสมไม่ถึง 10 ม. ไม่นับ แม้ขึ้นลงหลายครั้ง', () => {
    expect(sum(climbsOf(at(100, 106, 99, 105, 98, 104), 0))).toEqual([0, 0])
    expect(sum(climbsOf(at(100, 150, 145, 200, 195, 260, 252, 100), 0))).toEqual([160, 160])
  })
  test('ค่อยๆ ไต่ทีละน้อยยังนับ และจุดเดียวหรือไม่มีจุดไม่พัง', () => {
    expect(sum(climbsOf(at(0, 4, 8, 12, 16), 0))).toEqual([16, 0])
    expect([climbsOf([], 0), climbsOf(at(5), 0)]).toEqual([[], []])
  })
})

const NOW = new Date('2026-12-23T12:00:00+07:00')
const stations = (...kms: number[]) => mergeStations(kms.map((km) => station({ id: `k${km}`, ...beside(km) })), [], new Set())
const base = { startPercent: 80, reservePercent: 15, kmPerPercent: 4, dcConnector: 'CCS2' as const, now: NOW }
const hill = (parts: Climb[]) => ({ parts, climbPercentPer100m: 1, descentPercentPer100m: 0.6 })
const flatPart = (fromKm: number, toKm: number): Climb => ({ fromKm, toKm, climbM: 0, descentM: 0 })
const near = (km: number, percent: number) => ({ km, offKm: 0, percent })

describe('ทริปที่มีภูเขา', () => {
  const mountain = [flatPart(0, 100), { fromKm: 100, toKm: 120, climbM: 1000, descentM: 0 }, { fromKm: 120, toKm: 140, climbM: 0, descentM: 1000 }, flatPart(140, 200)]
  const trip = (startPercent: number, ...kms: number[]): Trip => createTrip([northRoute(200)], stations(...kms), { ...base, startPercent, climb: hill(mountain) })
  test('ความสูงศูนย์ได้เท่าทางราบ รวมระยะเข้าออกและช่วงเรือ', () => {
    const route = northRoute(200, [{ fromKm: 50, toKm: 80 }])
    const level = createTrip([route], [], base)
    const zero = createTrip([route], [], { ...base, climb: hill([flatPart(0, 60), flatPart(60, 200)]) })
    const from = { km: 10, offKm: 2, percent: 70 }
    const to = { km: 150, offKm: 3 }
    expect(drive(zero, from, to).percent).toBeCloseTo(drive(level, from, to).percent, 9)
    expect(kmAtPercent(zero, near(80, 70), 50)).toBeCloseTo(kmAtPercent(level, near(80, 70), 50), 9)
  })
  test('ครึ่งทางขึ้นคิดตามสัดส่วน และหา กม. ที่แบตลดถึงได้ตรงกัน', () => {
    const t = trip(80)
    expect(drive(t, near(100, 60), { km: 110, offKm: 0 }).percent).toBeCloseTo(60 - 2.5 - 5, 9)
    expect(kmAtPercent(t, near(100, 60), 52.5)).toBeCloseTo(110, 9)
  })
  test('หมดบนเขา ลงเขาแล้วไม่กลับมามีแบต', () => {
    const { end, emptyKm } = evaluate(trip(39), [])
    expect(end.status).toBe('unreachable')
    expect(emptyKm).toBeGreaterThan(110)
    expect(emptyKm).toBeLessThan(120)
  })
  test('ต่ำกว่าสำรองบนยอดเขาถือว่าเหลือน้อย แม้ลงมาแล้วเกินสำรอง', () => {
    const t = createTrip([northRoute(140)], [], { ...base, startPercent: 54, climb: hill(mountain) })
    const { end } = evaluate(t, [])
    expect(end.arrive).toBeCloseTo(54 - 35 - 10 + 6, 9)
    const high = { ...t, reservePercent: 14.5 }
    expect(evaluate(high, []).end).toMatchObject({ status: 'low' })
    expect(evaluate(high, []).end.arrive).toBeGreaterThan(14.5)
    expect(routeParts(high, [], false).some((p) => p.kind === 'low')).toBe(true)
  })
  test('จุดสำรองเมื่อชาร์จไม่ได้รวมการขึ้นเขา', () => {
    const t = trip(80, 100, 120)
    expect(nextIfUnavailable(t, t.points[0]!, 40)?.arrive).toBeCloseTo(40 - 5 - 10, 0)
  })
})

const kms = (trip: Trip) => autoPlan(trip).stops.map((s) => Math.round(s.point.km))

describe('ความสูงมาช้ากว่าแผนทางราบ', () => {
  const route = northRoute(300)
  const flatTrip = createTrip([route], stations(100, 150, 240), base)
  const steep = { ...flatTrip, climb: hill([flatPart(0, 200), { fromKm: 200, toKm: 240, climbM: 1500, descentM: 0 }, flatPart(240, 300)]) }
  test('จัดใหม่แล้วจุดแวะเปลี่ยน', () => {
    expect(kms(flatTrip)).toEqual([240])
    expect(kms(steep)).toEqual([150])
  })
  test('จุดที่ผู้ใช้เลือกไว้ไม่ถูกเปลี่ยนเอง แต่บอกได้ว่าไปไม่ถึง', () => {
    const { stops } = autoPlan(flatTrip)
    expect(evaluate(steep, stops).stops[0]).toMatchObject({ point: stops[0]!.point, status: 'low' })
    expect(replanRest(steep, stops).helps).toBe(true)
  })
  test('ไป-กลับ ขาขึ้นใช้แบตมากกว่าขาลง', () => {
    const go = northRoute(50)
    const up = climbsOf([{ km: 0, m: 0 }, { km: 50, m: 1000 }], 0)
    const down = climbsOf([{ km: 0, m: 1000 }, { km: 50, m: 0 }], 50)
    const t = createTrip([go, reversed(go)], [], { ...base, climb: hill([...up, ...down]) })
    expect(80 - drive(t, near(0, 80), { km: 50, offKm: 0 }).percent).toBeCloseTo(22.5, 9)
    expect(80 - drive(t, near(50, 80), { km: 100, offKm: 0 }).percent).toBeCloseTo(6.5, 9)
  })
})
