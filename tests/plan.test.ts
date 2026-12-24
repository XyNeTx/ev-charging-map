import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { OsmStation, Station } from '../src/features/stations/domain/schema.ts'
import { alternatives, nextIfUnavailable } from '../src/features/planning/domain/fallback.ts'
import { autoPlan } from '../src/features/planning/domain/auto-plan.ts'
import { UnverifiedNotice } from '../src/features/planning/ui/trip-answer.tsx'
import { changeOptions } from '../src/features/planning/application/plan-view.ts'
import { canAdd, canUse, isStale, likelyUse } from '../src/features/stations/domain/usable.ts'
import { createTrip, evaluate, type Stop, type Trip } from '../src/features/planning/domain/trip.ts'
import { longGaps } from '../src/features/planning/domain/gaps.ts'
import type { RouteOption } from '../src/features/routing/domain/route.ts'
import { beside, northRoute, osmStation, reversed, station } from './builders.ts'

const NOW = new Date('2026-12-23T12:00:00+07:00')
const dc = (count: number | null = 1, connector: 'CCS2' | 'CHAdeMO' = 'CCS2') => [{ type: 'DC' as const, connector, kw: null, count }]

type Spot = { km: number; east?: number }
const checked = (id: string, { km, east }: Spot, over: Partial<Station> = {}) => station({ id, chargers: dc(), ...beside(km, east), ...over })
const unchecked = (n: number, { km, east }: Spot, over: Partial<OsmStation> = {}) => osmStation({ osmId: `node/${n}`, chargers: dc(), ...beside(km, east), ...over })

type Options = Partial<Pick<Trip, 'startPercent' | 'dcConnector' | 'kmPerPercent' | 'reservePercent'>> & { osm?: OsmStation[]; legs?: RouteOption[] }
function trip(km: number, stations: Station[], { osm = [], legs = [northRoute(km)], ...over }: Options = {}): Trip {
  return createTrip(legs, mergeStations(stations, osm, new Set()), { startPercent: 100, dcConnector: 'CCS2', kmPerPercent: 4, reservePercent: 15, now: NOW, ...over })
}
const keys = (stops: readonly Stop[]) => stops.map((s) => s.point.station.key)
const stopAt = (t: Trip, key: string, chargeTo = 80, leg = 0): Stop => {
  const point = t.points.find((p) => p.station.key === key && p.leg === leg)
  if (!point) throw new Error(key)
  return { point, chargeTo }
}
const span = (t: Trip) => longGaps(t).map((g) => [Math.round(g.fromKm), Math.round(g.toKm)])
const sourceOn = (checkedAt: string) => station().sources.map((s) => ({ ...s, checkedAt }))

describe('จัดจุดแวะ', () => {
  test('แบตพอไม่ต้องแวะ', () => {
    expect(autoPlan(trip(340, [checked('a', { km: 200 })]))).toMatchObject({ stops: [], complete: true })
  })
  test('หลายจุด เลือกไกลสุดที่ไม่ต่ำกว่าสำรอง และชาร์จถึง 80%', () => {
    const t = trip(800, [100, 200, 330, 345, 450, 580, 700].map((km) => checked(`k${km}`, { km })))
    const plan = autoPlan(t)
    expect(keys(plan.stops)).toEqual(['k330', 'k580'])
    expect(plan).toMatchObject({ complete: true, reachKm: 800 })
    expect(plan.stops.map((s) => s.chargeTo)).toEqual([80, 80])
    expect(evaluate(t, plan.stops).end).toMatchObject({ status: 'ok' })
  })
  test('ถึงแล้วเหลือเกิน 80% ไม่ลดลง', () => {
    expect(autoPlan(trip(360, [checked('a', { km: 40 })])).stops[0]?.chargeTo).toBeCloseTo(90, 1)
  })
  test('ไม่มีจุดที่เข้าเกณฑ์ บอกว่าไปได้ถึงไหน', () => {
    const plan = autoPlan(trip(600, [checked('a', { km: 300 })]))
    expect(keys(plan.stops)).toEqual(['a'])
    expect(plan.complete).toBe(false)
    expect(plan.reachKm).toBeCloseTo(560, 0)
    expect(autoPlan(trip(600, []))).toMatchObject({ stops: [], complete: false, reachKm: 340 })
  })
  test('แบตน้อยตอนออก แวะจุดใกล้ต้นทางได้', () => {
    expect(keys(autoPlan(trip(200, [checked('a', { km: 5 })], { startPercent: 20 })).stops)).toEqual(['a'])
  })
  test('ไม่แวะจุดที่ห่างจากจุดแวะก่อนหน้าไม่เกิน 20 กม.', () => {
    const plan = autoPlan(trip(600, [checked('a', { km: 330 }), checked('b', { km: 349 })]))
    expect(plan).toMatchObject({ complete: false })
    expect(keys(plan.stops)).toEqual(['a'])
  })
  test('ไป-กลับไม่แวะสถานีเดิมติดกัน', () => {
    const go = northRoute(300)
    const t = trip(600, [checked('a', { km: 250 })], { legs: [go, reversed(go)], kmPerPercent: 3.5 })
    const plan = autoPlan(t)
    expect(plan.stops.map((s) => s.point.leg)).toEqual([0])
    expect(plan.complete).toBe(false)
  })
  test('เลี่ยงข้อมูลเก่า access null และจุดสำรองเมื่อมีจุดอื่น', () => {
    const old = { sources: sourceOn('2026-01-01T00:00:00+07:00') }
    const others = [checked('old', { km: 330 }, old), checked('unknown', { km: 325 }, { access: null }), checked('far', { km: 320, east: 7 })]
    expect(keys(autoPlan(trip(500, [checked('good', { km: 250 }), ...others])).stops)).toEqual(['good'])
    expect(keys(autoPlan(trip(500, others)).stops)).toEqual(['old'])
  })
  test('จุดตรวจแล้วที่ กม. 200 ชนะจุดยังไม่ได้ตรวจที่ กม. 300 แต่ที่ กม. 30 ไม่ชนะ', () => {
    const osm = [unchecked(1, { km: 300 })]
    expect(keys(autoPlan(trip(440, [checked('a', { km: 200 })], { osm })).stops)).toEqual(['a'])
    expect(keys(autoPlan(trip(440, [checked('a', { km: 30 })], { osm })).stops)).toEqual(['node/1'])
  })
  test('จุดที่เปิดเป็นเวลา ใช้เมื่อไม่มีจุดอื่น เพราะไม่รู้ว่าจะไปถึงกี่โมง', () => {
    const day = checked('day', { km: 320 }, { openHours: '08:30-16:30' })
    expect(keys(autoPlan(trip(500, [checked('a', { km: 250 }), day])).stops)).toEqual(['a'])
    expect(keys(autoPlan(trip(500, [day])).stops)).toEqual(['day'])
    expect(keys(autoPlan(trip(500, [checked('a', { km: 250 }), { ...day, openHours: '24/7' }])).stops)).toEqual(['day'])
  })
  test('จุดยังไม่ได้ตรวจ: เลือก access public ใกล้เส้นทางก่อน', () => {
    const osm = [unchecked(1, { km: 300 }), unchecked(2, { km: 330 }, { access: null }), unchecked(3, { km: 335, east: 7 })]
    expect(keys(autoPlan(trip(500, [], { osm })).stops)).toEqual(['node/1'])
  })
  test('ห่างจากจุดไกลสุดไม่เกิน 10 กม. เลือกจุดที่มีหัวใช้ได้มากกว่า', () => {
    const one = checked('one', { km: 330 })
    expect(keys(autoPlan(trip(500, [one, checked('three', { km: 321 }, { chargers: dc(3) })])).stops)).toEqual(['three'])
    expect(keys(autoPlan(trip(500, [one, checked('three', { km: 319 }, { chargers: dc(3) })])).stops)).toEqual(['one'])
  })
  test('เลือกจุดตรวจแล้วแล้วไปต่อไม่ได้ ใช้จุดยังไม่ได้ตรวจที่ไปถึงปลายทาง', () => {
    const osm = [unchecked(1, { km: 215 }), unchecked(2, { km: 470 })]
    const plan = autoPlan(trip(700, [checked('a', { km: 200 })], { osm }))
    expect(plan.complete).toBe(true)
    expect(keys(plan.stops)).toEqual(['node/1', 'node/2'])
  })
  test('รถ CHAdeMO ใช้เฉพาะหัวของตัวเอง และรถที่ไม่ระบุหัวไม่มีจุดให้แวะ', () => {
    const list = [checked('ccs', { km: 330 }), checked('cha', { km: 250 }, { chargers: dc(1, 'CHAdeMO') })]
    expect(keys(autoPlan(trip(450, list, { dcConnector: 'CHAdeMO' })).stops)).toEqual(['cha'])
    expect(autoPlan(trip(450, list, { dcConnector: null }))).toMatchObject({ stops: [], complete: false })
  })
  test('ไม่เกิน 25 จุด', () => {
    const list = Array.from({ length: 60 }, (_, i) => checked(`k${i}`, { km: (i + 1) * 25 }))
    const plan = autoPlan(trip(1500, list, { kmPerPercent: 0.5, startPercent: 100 }))
    expect(plan.complete).toBe(false)
    expect(plan.stops).toHaveLength(25)
  })
  test('เปลี่ยนจุดกลางแผน จุดก่อนหน้าไม่เปลี่ยน จุดหลังจัดใหม่', () => {
    const t = trip(1000, [200, 330, 450, 580, 700, 820].map((km) => checked(`k${km}`, { km })))
    const first = autoPlan(t).stops
    expect(keys(first)).toEqual(['k330', 'k580', 'k820'])
    const next = autoPlan(t, [...first.slice(0, 1), stopAt(t, 'k450')])
    expect(keys(next.stops)).toEqual(['k330', 'k450', 'k700', 'k820'])
    expect(next.stops[0]).toBe(first[0])
  })
  test('จุดที่ผู้ใช้เลือกไปไม่ถึง ไม่จัดต่อ', () => {
    const t = trip(900, [checked('a', { km: 450 }), checked('b', { km: 600 })])
    const plan = autoPlan(t, [stopAt(t, 'a')])
    expect(plan).toMatchObject({ complete: false })
    expect(keys(plan.stops)).toEqual(['a'])
    expect(plan.reachKm).toBeCloseTo(400, 0)
  })
})

describe('คิดแบตตามจุดแวะ', () => {
  const t = trip(500, [checked('a', { km: 200 }), checked('b', { km: 300, east: 2 })])
  test('ปรับ % เป้าหมาย: ไม่ต่ำกว่าที่เหลือเมื่อถึง และไม่เกิน 100', () => {
    expect(evaluate(t, [stopAt(t, 'a', 90)]).end.arrive).toBeCloseTo(15, 1)
    expect(evaluate(t, [stopAt(t, 'a', 10)]).stops[0]?.chargeTo).toBeCloseTo(50, 1)
    expect(evaluate(t, [stopAt(t, 'a', 120)]).stops[0]?.chargeTo).toBe(100)
  })
  test('จุดแวะคิดระยะเข้าและออก', () => {
    const { stops, end } = evaluate(t, [stopAt(t, 'b')])
    expect(stops[0]?.arrive).toBeCloseTo(100 - 302.6 / 4, 1)
    expect(end.arrive).toBeCloseTo(80 - 202.6 / 4, 1)
  })
  test('ไปไม่ถึงจุดแวะ จุดหลังจากนั้นและปลายทางไปไม่ถึงทั้งหมด', () => {
    const low = { ...t, startPercent: 40 }
    const result = evaluate(low, [stopAt(t, 'a'), stopAt(t, 'b')])
    expect(result.stops.map((s) => [s.status, s.chargeTo])).toEqual([['unreachable', null], ['unreachable', null]])
    expect(result.end).toEqual({ arrive: null, status: 'unreachable' })
    expect(result.emptyKm).toBeCloseTo(160, 1)
  })
  test('ชาร์จขาไปแล้ว ขากลับที่จุดเดิมไม่ถือว่าชาร์จ', () => {
    const go = northRoute(150)
    const both = trip(300, [checked('a', { km: 100 })], { legs: [go, reversed(go)] })
    expect(evaluate(both, [stopAt(both, 'a')]).end.arrive).toBeCloseTo(80 - 200 / 4, 1)
    expect(evaluate(both, [stopAt(both, 'a', 80, 1)]).end.arrive).toBeCloseTo(80 - 100 / 4, 1)
  })
  test('ช่วงเรือไม่คิดแบต ทั้งขาไปและขากลับ', () => {
    const ferry = northRoute(200, [{ fromKm: 50, toKm: 100 }])
    expect(evaluate(trip(400, [], { legs: [ferry, ferry] }), []).end.arrive).toBeCloseTo(100 - 300 / 4, 6)
  })
  test('ถ้าชาร์จไม่ได้: จุดถัดไปคิดจากเข้าไปแล้วกลับออกมา', () => {
    const point = stopAt(t, 'a').point
    const next = nextIfUnavailable(t, point, 50)
    expect(next?.point.station.key).toBe('b')
    expect(next?.driveKm).toBeCloseTo(102.6, 1)
    expect(next?.arrive).toBeCloseTo(50 - 102.6 / 4, 1)
    expect(nextIfUnavailable(t, stopAt(t, 'b').point, 50)).toBeNull()
  })
  test('จุดสำรองก่อนหน้าและถัดไปต้องไปถึงโดยไม่ต่ำกว่าสำรอง', () => {
    const many = trip(600, [250, 300, 335, 360].map((km) => checked(`k${km}`, { km })))
    const at = (key: string) => alternatives(many, [stopAt(many, key)], 0).map((o) => o.point.station.key)
    expect(at('k300')).toEqual(['k250', 'k335'])
    expect(at('k335')).toEqual(['k300'])
  })
})

const add = (over: Parameters<typeof station>[0], connector: 'CCS2' | null = 'CCS2') => mergeStations([station(over)], [], new Set()).map((s) => canAdd(s, connector))[0]

describe('จุดที่รถใช้ได้และข้อมูลเก่า', () => {
  test.each([
    [{}, true],
    [{ access: null }, true],
    [{ access: 'restricted' as const }, false],
    [{ access: 'customer' as const }, false],
    [{ status: 'unavailable' as const }, false],
    [{ chargers: [] }, false],
    [{ chargers: [{ type: 'DC' as const, connector: null, kw: null, count: null }] }, false],
    [{ chargers: dc(null) }, true],
  ])('%j → %s', (over, usable) => {
    expect(mergeStations([station(over)], [], new Set()).map((s) => canUse(s, 'CCS2'))).toEqual([usable])
  })
  test('ไม่รู้ชนิดหัวเพิ่มเองได้ แต่รู้ว่าหัวไม่ตรงหรือเข้าไม่ได้เพิ่มไม่ได้', () => {
    const unknownDc = { type: 'DC' as const, connector: null, kw: null, count: null }
    const ac = { type: 'AC' as const, connector: 'Type2' as const, kw: 22, count: 1 }
    expect([{}, { chargers: [] }, { chargers: [unknownDc] }, { chargers: [ac, unknownDc] }].map((o) => add(o))).toEqual([true, true, true, true])
    expect([{ chargers: [ac] }, { chargers: [{ ...ac, connector: null }] }, { chargers: [], access: 'restricted' as const }, { chargers: [], status: 'unavailable' as const }].map((o) => add(o))).toEqual([false, false, false, false])
    expect(add({ chargers: [] }, null)).toBe(false)
  })
  test('90 วันยังไม่เก่า 91 วันเก่า และใช้วันที่ล่าสุด', () => {
    const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString()
    expect(isStale(station({ sources: sourceOn(daysAgo(90)) }), NOW)).toBe(false)
    expect(isStale(station({ sources: sourceOn(daysAgo(91)) }), NOW)).toBe(true)
    expect(isStale(station({ sources: sourceOn(daysAgo(91)), ownerVerifiedAt: daysAgo(3) }), NOW)).toBe(false)
  })
})

describe('เตือนช่วงเกิน 80 กม.', () => {
  test('รวมช่วงต้นและปลาย และ 80 กม. พอดีไม่เตือน', () => {
    expect(span(trip(260, [checked('a', { km: 90 }), checked('b', { km: 169 })]))).toEqual([[0, 90], [169, 260]])
    expect(span(trip(80, []))).toEqual([])
  })
  test.each([
    ['CHAdeMO', { chargers: dc(1, 'CHAdeMO') }],
    ['restricted', { access: 'restricted' as const }],
    ['unavailable', { status: 'unavailable' as const }],
  ])('มีแต่ %s ต้องเตือน', (_, over) => {
    expect(span(trip(100, [checked('a', { km: 50 }, over)]))).toEqual([[0, 100]])
  })
  test('นับข้ามขา และนับจุดที่ยังไม่ได้ตรวจ', () => {
    const go = northRoute(100)
    const legs = [go, reversed(go)]
    expect(span(trip(200, [checked('a', { km: 50 })], { legs }))).toEqual([[50, 150]])
    expect(span(trip(200, [checked('a', { km: 50 })], { legs, osm: [unchecked(1, { km: 95 })] }))).toEqual([])
  })
  test('ไม่นับระยะบนเรือ', () => {
    expect(span(trip(100, [], { legs: [northRoute(100, [{ fromKm: 40, toKm: 70 }])] }))).toEqual([])
  })
})

const pluz = (id: string, spot: Spot, over: Partial<Station> = {}) => checked(id, spot, { operator: 'EV Station PluZ', chargers: [], ...over })
const merged = (over: Partial<Station>) => mergeStations([pluz('p', { km: 100 }, over)], [], new Set())

describe('เจ้าที่น่าจะมี CCS2', () => {
  const unknownDc = { type: 'DC' as const, connector: null, kw: 120, count: 2 }
  const ac = { type: 'AC' as const, connector: 'Type2' as const, kw: 22, count: 1 }

  test.each([
    [{}, true],
    [{ chargers: [unknownDc] }, true],
    [{ chargers: [ac] }, false],
    [{ status: 'unavailable' as const }, false],
    [{ access: 'restricted' as const }, false],
    [{ operator: 'PEA Volta' }, false],
    [{ operator: 'PEA Volta', chargers: [unknownDc] }, true],
    [{ operator: 'PEA Volta', chargers: [{ ...unknownDc, kw: 50 }] }, false],
    [{ operator: 'EleX by EGAT' }, false],
    [{ operator: 'EleX by EGAT', chargers: [unknownDc] }, true],
    [{ operator: 'SPARK EV' }, true],
    [{ operator: 'iGreen+', chargers: [unknownDc] }, false],
    [{ chargers: dc() }, false],
  ])('%j → %s', (over, likely) => {
    expect(merged(over).map((s) => likelyUse(s, 'CCS2'))).toEqual([likely])
  })
  test('รถหัวอื่นไม่นับ และไม่ถือว่ายืนยันแล้ว', () => {
    expect(merged({}).map((s) => [likelyUse(s, 'CHAdeMO'), likelyUse(s, null), canUse(s, 'CCS2')])).toEqual([[false, false, false]])
  })
  test('จุดที่ยืนยันแล้วพาไปถึงได้ ไม่เลือก PluZ ที่เดาแม้ไกลกว่า', () => {
    const plan = autoPlan(trip(500, [checked('a', { km: 200 }), pluz('p', { km: 320 })], { kmPerPercent: 5 }))
    expect(plan.complete).toBe(true)
    expect(keys(plan.stops)).toEqual(['a'])
  })
  test('ไม่มีจุดที่ยืนยันแล้ว ใช้ PluZ', () => {
    const plan = autoPlan(trip(500, [pluz('p', { km: 250 })]))
    expect(plan.complete).toBe(true)
    expect(keys(plan.stops)).toEqual(['p'])
  })
  test('จุดที่ยืนยันแล้วไปไม่ครบทาง ใช้ PluZ เฉพาะช่วงที่ขาด', () => {
    expect(keys(autoPlan(trip(700, [checked('a', { km: 250 }), pluz('p', { km: 450 })])).stops)).toEqual(['a', 'p'])
  })
  const gap = [checked('a', { km: 40 }), checked('b', { km: 289 }), pluz('q', { km: 186 }), pluz('p', { km: 384 })]
  test('เติม PluZ ต่อจากจุดที่ยืนยันแล้ว ไม่จัดใหม่ทั้งแผน', () => {
    const plan = autoPlan(trip(640, gap, { startPercent: 80 }))
    expect(plan.complete).toBe(true)
    expect(keys(plan.stops)).toEqual(['a', 'b', 'p'])
  })
  test('ยังไปไม่ถึง เก็บจุดที่ยืนยันแล้วไว้ครบ และเติมเมื่อไปได้ไกลขึ้น', () => {
    const plan = autoPlan(trip(900, gap, { startPercent: 80 }))
    expect(plan.complete).toBe(false)
    expect(keys(plan.stops)).toEqual(['a', 'b', 'p'])
  })
  test('ยังไปไม่ถึง ไม่ทิ้งจุดที่ยืนยันแล้วเพื่อ PluZ ที่ไปได้ไกลกว่านิดเดียว', () => {
    const plan = autoPlan(trip(528, [checked('a', { km: 5 }), pluz('q', { km: 16 })], { startPercent: 50 }))
    expect(plan.complete).toBe(false)
    expect(keys(plan.stops)).toEqual(['a'])
  })
  test('จุดที่ผู้ใช้เลือกไว้ไม่ถูกเปลี่ยน แล้วต่อด้วย PluZ', () => {
    const t = trip(640, gap, { startPercent: 80 })
    const kept = stopAt(t, 'a', 90)
    const plan = autoPlan(t, [kept])
    expect(plan.stops[0]).toBe(kept)
    expect(keys(plan.stops)).toEqual(['a', 'b', 'p'])
  })
  test('PluZ ที่ยืนยันแล้วว่ามีจริงและอยู่ริมทาง มาก่อนหมุดที่ไกลถนนหรือยังไม่ยืนยัน', () => {
    const pin = unchecked(1, { km: 251, east: 8.5 }, { operator: 'PTT', chargers: [] })
    expect(keys(autoPlan(trip(500, [pluz('v', { km: 250, east: 3.4 })], { osm: [pin] })).stops)).toEqual(['v'])
    expect(keys(autoPlan(trip(500, [pluz('near', { km: 250 }), pluz('far', { km: 251, east: 8.5 })])).stops)).toEqual(['near'])
  })
  test('ข้อความเหนือแผนนับ PluZ ที่ยังไม่ยืนยันชนิดหัว', () => {
    const t = trip(500, [pluz('p', { km: 250 })])
    expect(renderToStaticMarkup(createElement(UnverifiedNotice, { trip: t, stops: autoPlan(t).stops }))).toContain('มี 1 จุดที่ยังไม่ยืนยันหรือไม่รู้ชนิดหัวชาร์จ')
  })
  test('PluZ ที่แผนเลือกอยู่ในรายการเปลี่ยนจุดด้วย', () => {
    const t = trip(500, [pluz('p', { km: 250 })])
    expect(changeOptions(t, autoPlan(t).stops, 0).map((o) => o.point.station.key)).toEqual(['p'])
  })
})
