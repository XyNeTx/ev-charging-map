import { describe, expect, test } from 'vitest'
import { fromRefs, placeStop, recordEdit, removeStop, replanRest, setChargeTo, stopRefsSchema, toRefs, undoEdit, type PlanEdit } from '../src/features/planning/application/plan-edit.ts'
import { answerOf, changeOptions, NO_FILTER, passes, segmentsOf } from '../src/features/planning/application/plan-view.ts'
import { autoPlan } from '../src/features/planning/domain/auto-plan.ts'
import { shownPercent } from '../src/features/planning/domain/battery.ts'
import { alternatives, nextIfUnavailable } from '../src/features/planning/domain/fallback.ts'
import { createTrip, type Stop, type Trip } from '../src/features/planning/domain/trip.ts'
import type { RouteOption } from '../src/features/routing/domain/route.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { Station } from '../src/features/stations/domain/schema.ts'
import { canUse } from '../src/features/stations/domain/usable.ts'
import { answerText } from '../src/features/planning/ui/trip-answer.tsx'
import { fallbackText, gapText } from '../src/features/planning/ui/point-text.ts'
import { powerText, shortName, staleNote, stationWarnings } from '../src/features/stations/ui/labels.ts'
import { beside, northRoute, osmStation, reversed, station } from './builders.ts'

const NOW = new Date('2026-12-23T12:00:00+07:00')
const at = (km: number, over: Partial<Station> = {}) => station({ id: `k${km}`, ...beside(km), ...over })
const tripOf = (km: number, stations: Station[], over: Partial<Pick<Trip, 'startPercent' | 'reservePercent'>> = {}, legs: RouteOption[] = [northRoute(km)]) =>
  createTrip(legs, mergeStations(stations, [], new Set()), { startPercent: 100, reservePercent: 15, kmPerPercent: 4, dcConnector: 'CCS2', now: NOW, ...over })
const pointAt = (t: Trip, km: number, leg = 0) => {
  const point = t.points.find((p) => p.station.key === `k${km}` && p.leg === leg)
  if (!point) throw new Error(String(km))
  return point
}
const stop = (t: Trip, km: number, chargeTo = 80): Stop => ({ point: pointAt(t, km), chargeTo })
const kms = (stops: readonly Stop[]) => stops.map((s) => Math.round(s.point.km))

const long = tripOf(1000, [200, 330, 450, 580, 700, 820].map((km) => at(km)))
const auto = autoPlan(long).stops

/** กม. 330 ไม่รู้ชนิดหัว */
const withUnknown = tripOf(700, [at(200), at(330, { chargers: [] }), at(450), at(580)])

describe('กฎของหน้าจอ (design-handoff หัวข้อ 5)', () => {
  test('1. ปัด % ลงเสมอ', () => {
    expect(shownPercent(14.7)).toBe(14)
  })
  test('2. ไปไม่ถึงจุดแวะ: ช่วงหลังจากนั้นไม่มี % และคำตอบบอก กม. ที่หมด', () => {
    const low = { ...long, startPercent: 40 }
    const stops = [stop(low, 330), stop(low, 580)]
    const [first, second, last] = segmentsOf(low, stops)
    expect(first?.leave).toBe(40)
    expect(second).toMatchObject({ leave: null, arrive: null })
    expect(second?.points.every((p) => p.arrive === null)).toBe(true)
    expect(last).toMatchObject({ leave: null, arrive: null })
    expect(answerOf(low, stops)).toEqual({ kind: 'stuck', km: 100 })
  })
  test('3. จุดแวะที่เก็บไว้ใช้ได้เฉพาะเมื่อยังอยู่บนเส้นทาง', () => {
    expect(fromRefs(long, toRefs(auto))).toEqual(auto)
    expect(fromRefs(tripOf(1000, [at(330)]), toRefs(auto))).toBeNull()
    expect(stopRefsSchema.safeParse([{ key: 'a', leg: 3, chargeTo: 80 }]).success).toBe(false)
  })
  test('4. เปลี่ยนหรือเพิ่มจุด จุดก่อนหน้าไม่เปลี่ยน จุดหลังจัดใหม่', () => {
    expect(kms(auto)).toEqual([330, 580, 820])
    expect(kms(placeStop(long, auto, 1, pointAt(long, 450)))).toEqual([330, 450, 700, 820])
    expect(kms(placeStop(long, auto, null, pointAt(long, 200)))).toEqual([200, 450, 700, 820])
    expect(kms(placeStop(long, auto, null, pointAt(long, 700)))).toEqual([330, 580, 700, 820])
  })
  test('5. เอาจุดออกหรือปรับ "ชาร์จถึง" ไม่จัดใหม่เอง แต่บอกว่าจัดที่เหลือได้', () => {
    const removed = removeStop(auto, 1)
    expect(kms(removed)).toEqual([330, 820])
    expect(answerOf(long, removed)).toMatchObject({ kind: 'empty' })
    expect(kms(replanRest(long, removed).stops)).toEqual([330, 580, 820])
    const less = setChargeTo(auto, 0, 70)
    expect(kms(less)).toEqual([330, 580, 820])
    expect(answerOf(long, less)).toEqual({ kind: 'low' })
  })
  test('6. หน้าเปลี่ยนจุดแสดงเฉพาะจุดที่ไปถึงได้ จุดต่ำกว่าสำรองอยู่ท้าย', () => {
    const t = tripOf(1000, [200, 300, 360, 390, 450].map((km) => at(km)))
    expect(changeOptions(t, [stop(t, 300)], 0).map((o) => [Math.round(o.point.km), o.low])).toEqual([[300, false], [200, false], [390, true], [360, true]])
  })
})

describe('คำตอบบนสุดของแผน', () => {
  test('แบตพอ', () => {
    expect(answerOf(long, auto)).toMatchObject({ kind: 'ok', stops: 3 })
    expect(answerOf(tripOf(100, []), [])).toMatchObject({ kind: 'ok', stops: 0 })
  })
  test('ไม่พบจุดที่ไปต่อได้', () => {
    const t = tripOf(700, [at(300)])
    const answer = answerOf(t, autoPlan(t).stops)
    expect(answer.kind === 'stuck' && Math.round(answer.km)).toBe(560)
  })
})

const empty = (startPercent: number, stations: Station[]) => answerOf(tripOf(700, stations, { startPercent }), [])

test('แบตตอนออกไม่พอถึงจุดแรก บอกให้ชาร์จก่อน แต่ถ้าเต็มแล้วก็ไปไม่ถึงให้บอกว่าไม่พบจุด', () => {
  expect(empty(20, [at(300)])).toEqual({ kind: 'charge-first', first: null })
  expect(empty(20, [at(500)])).toMatchObject({ kind: 'stuck' })
  expect(empty(100, [])).toMatchObject({ kind: 'stuck' })
})

describe('แบตน้อย', () => {
  const low = tripOf(500, [at(8), at(250)], { startPercent: 15 })
  test('แบตไม่เกินที่เผื่อไว้ บอกจุดใกล้สุดที่ยังไปถึง', () => {
    expect(answerOf(low, [])).toMatchObject({ kind: 'charge-first', first: { point: { station: { key: 'k8' } } } })
    expect(answerText(answerOf(low, []), 'ปลายทาง', 15).note).toMatch(/^ไปชาร์จที่ .* ก่อน อีก \d+\.\d กม\. ถึงแล้วแบตเหลือ 1[23]%$/)
  })
  test('ไม่มีจุดที่รู้ชนิดหัวในระยะ บอกจุดที่น่าจะใช้ได้พร้อมคำเตือน มีแล้วบอกจุดที่รู้ก่อน', () => {
    const likely = at(5, { operator: 'EV Station PluZ', chargers: [] })
    const only = answerOf(tripOf(500, [likely, at(250)], { startPercent: 15 }), [])
    expect(only).toMatchObject({ kind: 'charge-first', first: { likely: true, point: { station: { key: 'k5' } } } })
    expect(answerText(only, 'ปลายทาง', 15).note).toMatch(/น่าจะมี CCS2 แต่ยังไม่ยืนยัน บางสาขาอาจมีแค่ Type 2 เช็กในแอปก่อนไป$/)
    const pin = mergeStations([at(250)], [osmStation({ operator: 'EV Station PluZ', chargers: [], ...beside(5) })], new Set())
    const trip = createTrip([northRoute(500)], pin, { startPercent: 15, reservePercent: 15, kmPerPercent: 4, dcConnector: 'CCS2', now: NOW })
    expect(answerText(answerOf(trip, []), 'ปลายทาง', 15).note).toMatch(/\(ยังไม่ยืนยันว่ามีจริง\)$/)
    expect(answerOf(tripOf(500, [likely, at(8), at(250)], { startPercent: 15 }), [])).toMatchObject({ first: { likely: false, point: { station: { key: 'k8' } } } })
  })
  test('แวะจุดนั้นแล้วแผนใช้ได้ ไม่บอกว่าไปไม่ถึงอีก', () => {
    const stops = placeStop(low, [], null, pointAt(low, 8))
    expect(kms(stops)).toEqual([8, 250])
    expect(answerOf(low, stops)).toMatchObject({ kind: 'ok', stops: 2 })
  })
  test('จุดชาร์จข้างต้นทางที่ กม. 0 ใช้ได้', () => {
    const t = tripOf(500, [at(0), at(200)], { startPercent: 16 })
    expect(kms(autoPlan(t).stops)).toEqual([0, 200])
  })
  test('ลดเป้าชาร์จจนไปต่อไม่ได้ บอกให้ชาร์จเพิ่ม ไม่ใช่บอกว่าไม่พบจุดชาร์จ', () => {
    const t = tripOf(400, [at(150)])
    const plan = autoPlan({ ...t, startPercent: 80 })
    expect(answerOf({ ...t, startPercent: 80 }, plan.stops)).toMatchObject({ kind: 'ok' })
    expect(answerOf({ ...t, startPercent: 80 }, setChargeTo(plan.stops, 0, 50))).toEqual({ kind: 'charge-more', number: 1 })
  })
  test('จุดชาร์จที่ปลายทางอยู่ในช่วงสุดท้าย', () => {
    const t = tripOf(300, [at(150), at(300)])
    expect(segmentsOf(t, []).at(-1)?.points.map((p) => p.point.station.key)).toEqual(['k150', 'k300'])
  })
})

describe('ช่วงระหว่างจุดแวะ', () => {
  test('ระยะ จุดระหว่างทาง และช่วงที่ไม่พบจุด', () => {
    const t = tripOf(400, [at(100), at(300), at(350)])
    const [first, last] = segmentsOf(t, [stop(t, 300)])
    expect(first?.driveKm).toBeCloseTo(300, 0)
    expect(first?.points.map((p) => Math.round(p.point.km))).toEqual([100])
    expect(first?.gaps.map((g) => Math.round(g.driveKm))).toEqual([100, 200])
    expect(first?.points[0]?.arrive).toBeCloseTo(75, 0)
    expect(last?.points.map((p) => Math.round(p.point.km))).toEqual([350])
    expect(last?.gaps).toEqual([])
  })
  test('ไป-กลับ บอกแบตตอนถึงปลายทางในช่วงที่กลับรถ', () => {
    const go = northRoute(200)
    const t = tripOf(400, [at(150)], {}, [go, reversed(go)])
    const segments = segmentsOf(t, [{ point: pointAt(t, 150, 1), chargeTo: 80 }])
    expect(segments.map((s) => s.turn?.arrive)).toEqual([50, undefined])
    const end = tripOf(400, [station({ id: 'k201', ...beside(201) })], {}, [go, reversed(go)])
    const turns = (leg: number) => segmentsOf(end, [{ point: pointAt(end, 201, leg), chargeTo: 80 }]).map((s) => s.turn !== undefined)
    expect([turns(0), turns(1)]).toEqual([[false, true], [true, false]])
  })
})

test('เลิกทำ: กลับไปก่อนเปลี่ยน และลาก slider ต่อเนื่องนับครั้งเดียว', () => {
  const start: PlanEdit = { stops: toRefs(auto), undo: null }
  const a = recordEdit(start, setChargeTo(auto, 0, 85), 'x', 'charge-0')
  const b = recordEdit(a, setChargeTo(auto, 0, 90), 'x', 'charge-0')
  expect(b.stops[0]?.chargeTo).toBe(90)
  expect(undoEdit(b)).toEqual(start)
  const c = recordEdit(b, removeStop(auto, 1), 'y', 'remove')
  expect(undoEdit(c)).toEqual({ stops: b.stops, undo: null })
})

const dc = (kw: number | null, count: number | null) => [{ type: 'DC' as const, connector: 'CCS2' as const, kw, count }]
const verified = (chargers: Station['chargers']) => mergeStations([station({ chargers })], [], new Set())[0]!

describe('filter ในหน้าเปลี่ยนจุด', () => {
  const osm = mergeStations([], [osmStation({ operator: 'EA' })], new Set())[0]!
  test('นับกำลังของตู้ และหัว DC ของเจ้าที่น่าจะมี CCS2', () => {
    const heads = { type: 'DC' as const, kw: null, cabinetKw: 180, count: 4 }
    const of = (operator: string, connector: 'CCS2' | null) => mergeStations([station({ operator, chargers: [{ ...heads, connector }] })], [], new Set())[0]!
    for (const filter of [{ ...NO_FILTER, hub: true }, { ...NO_FILTER, fast: true }]) {
      expect([of('EA', 'CCS2'), of('EV Station PluZ', null), of('iGreen+', null)].map((s) => passes(s, 'CCS2', filter))).toEqual([true, true, false])
    }
  })
  test('4 หัว, 150 kW, ตรวจแล้ว และผู้ให้บริการ ค่าที่ไม่รู้ไม่ผ่าน', () => {
    expect([dc(50, 4), dc(50, 3), dc(50, null)].map((c) => passes(verified(c), 'CCS2', { ...NO_FILTER, hub: true }))).toEqual([true, false, false])
    expect([dc(150, 1), dc(120, 1), dc(null, 1)].map((c) => passes(verified(c), 'CCS2', { ...NO_FILTER, fast: true }))).toEqual([true, false, false])
    expect([verified(dc(50, 1)), osm].map((s) => passes(s, 'CCS2', { ...NO_FILTER, verified: true }))).toEqual([true, false])
    expect([verified(dc(50, 1)), osm].map((s) => passes(s, 'CCS2', { ...NO_FILTER, operator: 'EA' }))).toEqual([false, true])
  })
})

const unknownDc = { type: 'DC' as const, connector: null, kw: null, count: null }

const named = (over: Partial<Station>) => mergeStations([station(over)], [], new Set())[0]!

const next = (arrive: number) => ({ point: pointAt(long, 330), driveKm: 60, arrive })

const checked = (day: string) => named({ sources: [{ ...station().sources[0]!, checkedAt: `${day}T09:00:00+07:00` }] })

const warn = (chargers: Station['chargers']) => stationWarnings(verified(chargers), 'CCS2')

const said = (t: Trip) => answerText(answerOf(t, autoPlan(t).stops), 'ปลายทาง', t.reservePercent)

describe('ป้ายคำตอบ', () => {
  test('ไม่ต้องชาร์จกับต้องชาร์จต่างกันทั้งป้ายและข้อความ', () => {
    expect(said(tripOf(100, []))).toEqual({ title: 'ไปถึงได้เลย', why: null, note: 'ไม่ต้องชาร์จ ถึงปลายทางแบตเหลือ 75%', tone: 'ok' })
    expect(said(long)).toMatchObject({ title: 'ต้องแวะชาร์จ 3 ครั้ง', why: 'ไม่ชาร์จจะไปได้แค่ราว 400 กม.', tone: 'charge' })
  })
  test('ไม่ชาร์จก็ถึงแต่ต่ำกว่าสำรอง และแวะทั้งที่ไม่จำเป็น', () => {
    const near = tripOf(360, [at(200)])
    expect(said(near)).toMatchObject({ title: 'ต้องแวะชาร์จ 1 ครั้ง', why: 'ไม่ชาร์จก็ถึง แต่แบตเหลือ 10%' })
    const extra = tripOf(200, [at(100)])
    expect(answerText(answerOf(extra, [stop(extra, 100)]), 'ปลายทาง', 15)).toMatchObject({ title: 'แวะชาร์จ 1 ครั้ง', why: 'ไม่ชาร์จก็ถึง แบตเหลือ 50%', tone: 'charge' })
  })
})

describe('จุดที่ไม่รู้ชนิดหัว', () => {
  test('ระบบไม่เลือกให้เองและไม่ใช้เป็นจุดสำรอง แต่ผู้ใช้เพิ่มเองได้', () => {
    const plan = autoPlan(withUnknown).stops
    expect(kms(plan)).not.toContain(330)
    expect(alternatives(withUnknown, [stop(withUnknown, 450)], 0).map((o) => Math.round(o.point.km))).toEqual([200])
    expect(nextIfUnavailable(withUnknown, pointAt(withUnknown, 200), 50)?.point.station.key).toBe('k450')
    expect(kms(placeStop(withUnknown, plan, null, pointAt(withUnknown, 330)))).toContain(330)
  })
})

describe('ข้อความของจุดชาร์จ', () => {
  test('จุดที่ไปต่อเมื่อชาร์จไม่ได้ ต่ำกว่าแบตสำรองหรือไม่พบจุดถือว่าเสี่ยง', () => {
    expect([15, 14.9, -1].map((a) => fallbackText(next(a), 15).risky)).toEqual([false, true, true])
    expect(fallbackText(next(1.4), 15).text).toContain('แบตจะเหลือ 1%')
    expect(fallbackText(null, 15).risky).toBe(true)
  })
  test('ข้อมูลเก่าบอกรวมครั้งเดียวพร้อมวันที่เก่าสุด ไม่นับเป็นคำเตือนของจุด', () => {
    const old = checked('2024-05-31')
    expect(staleNote([checked('2026-12-01'), checked('2025-01-02'), old], NOW)).toContain('31 พ.ค. 2024')
    expect(staleNote([checked('2026-12-01')], NOW)).toBeNull()
    expect(stationWarnings(old, 'CCS2')).toEqual([])
  })
  test('ไม่รู้ชนิดหัวเตือนให้เช็ก ไม่บอกว่าใช้ไม่ได้', () => {
    expect([warn([]), warn([unknownDc])]).toEqual([['ไม่รู้ว่ามีหัว CCS2 ไหม เช็กในแอปก่อนไป'], ['ไม่รู้ว่ามีหัว CCS2 ไหม เช็กในแอปก่อนไป']])
    expect(warn([{ ...unknownDc, connector: 'CHAdeMO' }])).toEqual(['CHAdeMO ใช้ชาร์จ DC กับรถคันนี้ไม่ได้'])
  })
  test('ตัดชื่อผู้ให้บริการที่นำหน้า', () => {
    expect(shortName(named({ name: 'PEA VOLTA ตาก', operator: 'PEA VOLTA' }))).toBe('ตาก')
    expect(shortName(named({ name: 'PEA VOLTAตาก', operator: 'PEA VOLTA' }))).toBe('PEA VOLTAตาก')
    expect(shortName(named({ name: 'EleX', operator: 'EleX' }))).toBe('EleX')
  })
  test('บอกความเร็วและจำนวนหัวโดยไม่เดาส่วนที่ไม่รู้', () => {
    expect(powerText(verified([...dc(50, 2), ...dc(null, 1)]), 'CCS2')).toBe('50 kW · 3 หัว')
    expect(powerText(verified(dc(120, null)), 'CCS2')).toBe('120 kW')
    expect(powerText(verified(dc(null, null)), 'CCS2')).toBe('ไม่ทราบกำลังไฟและจำนวนหัว')
    expect(powerText(verified([]), null)).toBe('ไม่ทราบกำลังไฟและจำนวนหัว')
  })
  test('หัวไม่ตรงกับรถ บอกของทั้งจุดคู่กับคำเตือน', () => {
    expect(powerText(verified(dc(50, 2)), 'CHAdeMO')).toBe('50 kW · 2 หัว')
    expect(stationWarnings(verified(dc(50, 2)), 'CHAdeMO')).toEqual(['CCS2 ใช้ชาร์จ DC กับรถคันนี้ไม่ได้'])
  })
})

describe('จุดตรวจแล้วที่ยังมีเรื่องไม่แน่', () => {
  const PEA = 'PEA ลงตำแหน่งไว้สองที่ไม่ตรงกัน เช็กในแอป PEA VOLTA ก่อนไป'
  const TRAT = 'ชนิดหัวมาจากสถิติของผู้ให้บริการ ไม่ใช่รายสาขา เช็กในแอปก่อนไป'

  test.each([
    ...['186', '187', '262'].map((n) => [`pea-volta-no-${n}`, PEA] as const),
    ...['03', '07', '08', '10', '11', '15', '24'].map((n) => [`trat-${n}`, TRAT] as const),
  ])('%s มีคำเตือนและยังใช้จัดแผนได้', (id, caution) => {
    const s = named({ id })
    expect(s.caution).toBe(caution)
    expect(stationWarnings(s, 'CCS2')).toContain(caution)
    expect(canUse(s, 'CCS2')).toBe(true)
  })

  test('แผนอัตโนมัติเลือกจุดตรวจแล้วที่ไม่มีคำเตือนก่อน แม้อยู่ใกล้กว่า', () => {
    expect(kms(autoPlan(tripOf(500, [at(250), at(300)])).stops)).toEqual([300])
    const t = tripOf(500, [at(250), at(300, { id: 'trat-03' })])
    expect(autoPlan(t).stops.map((s) => s.point.station.key)).toEqual(['k250'])
  })

  const doubtful = { id: 'trat-03', openHours: 'Mo-Su 05:00-18:00', ...beside(8) }

  test('จุดสำรองบอกเวลาเปิดและคำเตือนของจุดนั้น', () => {
    const t = tripOf(500, [station(doubtful)])
    const point = t.points[0]!
    expect(fallbackText({ point, driveKm: 8, arrive: 40 }, 15).text).toBe(`ไปต่อที่ ${shortName(point.station)} อีก 8 กม. แบตจะเหลือ 40% เปิด ทุกวัน 05:00-18:00 ${TRAT}`)
    const allDay = tripOf(500, [at(8, { openHours: '24/7' })]).points[0]!
    expect(fallbackText({ point: allDay, driveKm: 8, arrive: 40 }, 15).text).toMatch(/40% เปิดตลอด 24 ชม\.$/)
  })

  test('บอกให้ชาร์จก่อน บอกเวลาเปิดและคำเตือนของจุดที่แนะนำด้วย', () => {
    const t = tripOf(500, [station(doubtful), at(250)], { startPercent: 15 })
    expect(answerText(answerOf(t, []), 'ปลายทาง', 15).note).toContain(`% เปิด ทุกวัน 05:00-18:00 ${TRAT}`)
  })
})

test('ช่วงยาวบอกว่าไม่พบจุดที่รู้ว่าใช้กับรถนี้ได้ เพราะอาจมี PluZ ที่น่าจะใช้ได้อยู่ในช่วง', () => {
  expect(gapText({ fromKm: 0, toKm: 93, driveKm: 93 })).toBe('ช่วง 93 กม. ก่อนถึงที่นี่เราไม่พบจุดที่รู้ว่าใช้กับรถนี้ได้')
})
