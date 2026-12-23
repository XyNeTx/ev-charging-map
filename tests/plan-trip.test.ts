import { describe, expect, test, vi } from 'vitest'
import { findLegs, planTrip } from '../src/features/planning/application/plan-trip.ts'
import { createTrip } from '../src/features/planning/domain/trip.ts'
import type { FindRoutes, RouteOption, RouteResult } from '../src/features/routing/domain/route.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { LngLat } from '../src/shared/geo/distance.ts'
import { beside, northRoute, reversed, station } from './builders.ts'

const A: LngLat = [100, 14]
const B: LngLat = [100, 17]
const go = northRoute(300)
const longer = northRoute(320)
const back = reversed(go)
const choose = (routes: readonly RouteOption[]) => routes[1]
const ok = (...routes: RouteOption[]): RouteResult => ({ status: 'ok', routes, snapKm: { from: 0, to: 2 } })

describe('หาเส้นทางแต่ละขา', () => {
  test('ขาเดียวใช้เส้นแรก', async () => {
    const find = vi.fn<FindRoutes>(async () => ok(go, longer))
    expect(await findLegs(find, { from: A, to: B, round: false })).toEqual({ status: 'ok', legs: [{ route: go, snapKm: { from: 0, to: 2 } }] })
    expect(find).toHaveBeenCalledTimes(1)
  })
  test('ไป-กลับหาขากลับแยก ไม่กลับเส้นขาไป', async () => {
    const find = vi.fn<FindRoutes>(async (from) => ok(from === A ? go : back))
    const result = await findLegs(find, { from: A, to: B, round: true })
    expect(find.mock.calls).toEqual([[A, B], [B, A]])
    expect(result.status === 'ok' && result.legs.map((l) => l.route)).toEqual([go, back])
  })
  test('เลือกเส้นทางเอง และบอกขาที่ไม่มีเส้นให้เลือก', async () => {
    const find: FindRoutes = async (from) => (from === A ? ok(go, longer) : ok(back))
    expect(await findLegs(find, { from: A, to: B, round: false, choose })).toMatchObject({ legs: [{ route: longer }] })
    expect(await findLegs(find, { from: A, to: B, round: true, choose })).toEqual({ status: 'none-chosen', leg: 1, found: 1 })
  })
  test('ขากลับไม่มีเส้นทาง', async () => {
    const find: FindRoutes = async (from) => (from === A ? ok(go) : { status: 'no-route' })
    expect(await findLegs(find, { from: A, to: B, round: true })).toEqual({ status: 'no-route', leg: 1 })
  })
})

test('จัดแผนจากเส้นทางที่เลือก ได้จุดแวะ แบต และช่วงที่ไม่พบจุดพร้อมกัน', () => {
  const stations = mergeStations([station({ id: 'a', ...beside(280) })], [], new Set())
  const { plan, evaluation, gaps } = planTrip(createTrip([go, back], stations, { startPercent: 100, reservePercent: 15, dcConnector: 'CCS2', kmPerPercent: 5, now: new Date('2026-12-23T12:00:00+07:00') }))
  expect(plan).toMatchObject({ complete: true, reachKm: 600 })
  expect(plan.stops.map((s) => s.point.leg)).toEqual([1])
  expect(evaluation.end.arrive).toBeCloseTo(80 - 280 / 5, 0)
  expect(gaps.map((g) => [Math.round(g.fromKm), Math.round(g.toKm)])).toEqual([[0, 280], [320, 600]])
})
