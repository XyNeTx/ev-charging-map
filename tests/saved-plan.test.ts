import { describe, expect, test, vi } from 'vitest'
import { lostStops, savedPlanOf, savedPlanSchema, withSavedRoutes, type SavedPlan } from '../src/features/planning/application/saved-plan.ts'
import { fromRefs } from '../src/features/planning/application/plan-edit.ts'
import { emptyTripForm, isGps } from '../src/features/planning/application/trip-form.ts'
import { autoPlan } from '../src/features/planning/domain/auto-plan.ts'
import type { Climb } from '../src/features/planning/domain/climb.ts'
import { createTrip } from '../src/features/planning/domain/trip.ts'
import type { Place } from '../src/features/places/domain/schema.ts'
import type { FindRoutes } from '../src/features/routing/domain/route.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { Station } from '../src/features/stations/domain/schema.ts'
import { filesIn } from '../src/shared/browser/keep-page.ts'
import { beside, northRoute, reversed, station } from './builders.ts'

const now = new Date('2026-12-25T00:00:00Z')
const from: Place = { name: 'ต้นทาง', detail: '', at: [100, 14] }
const to: Place = { name: 'ปลายทาง', detail: '', at: [100, 18] }
const [go, other] = [northRoute(400), northRoute(420)]
const back = reversed(go)
const climbs: Climb[] = [{ fromKm: 0, toKm: 400, climbM: 300, descentM: 0 }]
const snapKm = { from: 0, to: 0 }
const at = (km: number, over: Partial<Station> = {}) => station({ id: `k${km}`, name: `จุด ${km}`, ...beside(km), ...over })
const tripOf = (stations: Station[]) => createTrip([go], mergeStations(stations, [], new Set()), { startPercent: 80, reservePercent: 15, kmPerPercent: 4, dcConnector: 'CCS2', now })
const { stops } = autoPlan(tripOf([at(200)]))
const input = { form: { ...emptyTripForm, from, to, round: true }, out: { status: 'ok' as const, routes: [go, other], snapKm }, back: { status: 'ok' as const, routes: [back], snapKm }, climbs: [climbs, null], legs: [go, back], stops, now }
const plan = savedPlanOf(input)
/** ผ่านการเก็บลงเครื่องแล้วอ่านกลับ */
const stored = (p: SavedPlan) => savedPlanSchema.parse(structuredClone(p))
const offline = () => vi.fn<FindRoutes>(() => Promise.reject(new Error('offline')))
const noClimbs = () => vi.fn(() => Promise.reject(new Error('offline')))

describe('แผนที่เก็บไว้', () => {
  test('เก็บแล้วอ่านกลับได้เท่าเดิม ทริปเดิมได้ id เดิม ไปกลับเป็นคนละทริปกับขาเดียว', () => {
    expect(stored(plan)).toEqual(plan)
    expect(plan.stops).toMatchObject([{ key: 'k200', name: 'จุด 200' }])
    expect(savedPlanOf({ ...input, form: { ...input.form, startPercent: 50 } }).id).toBe(plan.id)
    expect(savedPlanOf({ ...input, form: { ...input.form, round: false }, back: null, legs: [go], climbs: [climbs] }).id).not.toBe(plan.id)
  })
  test('ตำแหน่ง GPS เก็บเป็นที่ธรรมดา ไม่ถูกมองว่าเป็นตำแหน่งตอนนี้', () => {
    const { form } = stored(savedPlanOf({ ...input, form: { ...input.form, from: { ...from, name: 'ตำแหน่งของฉัน', accuracyM: 12 } } }))
    expect(form.from).toEqual({ name: 'ตำแหน่งตอนเก็บแผน', detail: '', at: from.at })
    expect(isGps(form.from)).toBe(false)
  })
})

describe('หาเส้นทางเมื่อมีแผนที่เก็บไว้', () => {
  test('ไม่มีเน็ตใช้ของที่เก็บทั้งขาไปและกลับ ที่อื่นยังผิดพลาด', async () => {
    const finder = withSavedRoutes(() => Promise.resolve([stored(plan)]), offline(), noClimbs())
    expect(await finder.findRoutes(from.at, to.at)).toEqual(input.out)
    expect(await finder.findRoutes(to.at, from.at)).toEqual(input.back)
    await expect(finder.findRoutes(from.at, [101, 15])).rejects.toThrow('offline')
  })
  test('มีเน็ตใช้เส้นทางล่าสุด เว้นแต่ผู้ใช้เปิดแผนที่เก็บไว้', async () => {
    const online = vi.fn<FindRoutes>(() => Promise.resolve({ status: 'ok', routes: [other], snapKm }))
    const finder = withSavedRoutes(() => Promise.resolve([]), online, noClimbs())
    expect(await finder.findRoutes(from.at, to.at)).toMatchObject({ routes: [other] })
    finder.use(stored(plan))
    expect(await finder.findRoutes(from.at, to.at)).toEqual(input.out)
    expect(online).toHaveBeenCalledOnce()
  })
  test('ขึ้นลงเขาของเส้นที่เก็บไว้ไม่ถามเน็ต และขากลับนับ กม. ต่อจากขาไป', async () => {
    const ask = noClimbs()
    const finder = withSavedRoutes(() => Promise.resolve([]), offline(), ask)
    finder.use(savedPlanOf({ ...input, climbs: [climbs, climbs] }))
    const [out, home] = [await finder.findRoutes(from.at, to.at), await finder.findRoutes(to.at, from.at)]
    if (out.status !== 'ok' || home.status !== 'ok') throw new Error('ไม่มีเส้นทาง')
    expect(await finder.findClimbs([out.routes[0]!, home.routes[0]!])).toEqual([climbs[0], { ...climbs[0], fromKm: 400, toKm: 800 }])
    expect(ask).not.toHaveBeenCalled()
    await expect(finder.findClimbs([out.routes[1]!])).rejects.toThrow('offline')
  })
  test('อ่านที่เก็บไม่ได้ เว็บยังใช้ได้ตามปกติ', async () => {
    const finder = withSavedRoutes(() => Promise.reject(new Error('ปิดไว้')), () => Promise.resolve({ status: 'no-route' }), noClimbs())
    expect(await finder.findRoutes(from.at, to.at)).toEqual({ status: 'no-route' })
  })
})

test('จุดแวะที่ปิดหรือหายไปบอกชื่อ และไม่ใช้แผนเดิม', () => {
  for (const stations of [[at(210)], [at(200, { status: 'closed' })], [at(200, { status: 'unavailable' })]]) {
    const trip = tripOf(stations)
    expect(lostStops(trip, plan.stops)).toEqual(['จุด 200'])
    expect(fromRefs(trip, plan.stops)).toBeNull()
  }
  expect(lostStops(tripOf([at(200)]), plan.stops)).toEqual([])
})

test('ไฟล์ที่ต้องเก็บคู่กับหน้าเว็บ มีแค่ไฟล์ของเว็บเองและไม่ซ้ำ', () => {
  const html = '<link href="/_next/static/a.css"/><link href="/_next/static/f.woff2"/><script src="/_next/static/b.js?dpl=1&amp;x=2"></script><script src="/_next/static/b.js?dpl=1&amp;x=2"></script><script src="https://other.example/_next/static/c.js"></script><a href="/api/stations">'
  expect(filesIn(html)).toEqual({ all: ['/_next/static/a.css', '/_next/static/f.woff2', '/_next/static/b.js?dpl=1&x=2'], scripts: ['/_next/static/b.js?dpl=1&x=2'] })
})
