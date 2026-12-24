import { describe, expect, test } from 'vitest'
import { compareRoutes } from '../src/features/planning/application/route-compare.ts'
import { createTrip } from '../src/features/planning/domain/trip.ts'
import { apartAt } from '../src/features/routing/domain/label.ts'
import type { RouteOption } from '../src/features/routing/domain/route.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { Station } from '../src/features/stations/domain/schema.ts'
import { beside, northRoute, station } from './builders.ts'

const settings = { dcConnector: 'CCS2', kmPerPercent: 4, reservePercent: 15, now: new Date('2026-12-23T12:00:00+07:00') } as const
const at = (km: number, over: Partial<Station> = {}, eastKm = 0) => station({ id: `k${km}`, ...beside(km, eastKm), ...over })
const heads = (count: number | null): Partial<Station> => ({ chargers: [{ type: 'DC', connector: 'CCS2', kw: 120, count }] })
const straight = northRoute(200)
/** อ้อมไปทางตะวันออก 0.3 องศาตรงกลาง */
const around: RouteOption = { ...straight, geometry: straight.geometry.map(([lng, lat], i) => [lng + 0.3 * Math.sin((Math.PI * i) / 200), lat] as const) }
const merged = (...stations: Station[]) => mergeStations(stations, [], new Set())

describe('เทียบจุดชาร์จของแต่ละเส้นทาง', () => {
  const stations = merged(at(50, heads(2)), at(120, heads(4)), at(150, { chargers: [] }), at(170, { access: 'restricted' }), at(60, heads(6), 8))
  test('นับเฉพาะจุดที่รถใช้ได้และห่างทางไม่เกิน 5 กม. แยกจุดที่ไม่รู้หัว', () => {
    const [view] = compareRoutes([straight], ['ตรง'], stations, settings)
    expect(view?.charging).toMatchObject({ stations: 2, heads: 6, moreHeads: false, unknown: 1 })
    expect(view?.charging?.dots).toHaveLength(2)
  })
  test('ไม่รู้จำนวนหัวไม่นับเป็น 0 เงียบๆ', () => {
    const [view] = compareRoutes([straight], ['ตรง'], merged(at(50, heads(2)), at(90, heads(null))), settings)
    expect(view?.charging).toMatchObject({ stations: 2, heads: 2, moreHeads: true })
  })
  test('ช่วงไกลสุดที่ไม่พบจุด รวมต้นทางและปลายทาง', () => {
    const [view] = compareRoutes([straight], ['ตรง'], merged(at(40), at(70)), settings)
    expect(view?.charging?.gapKm).toBeCloseTo(130, 0)
  })
  test('ยังไม่เลือกรถก็เห็นเส้นทางได้', () => {
    expect(compareRoutes([straight, around], ['ก', 'ข'], stations, null).map((v) => [v.label, v.charging])).toEqual([
      ['ก', null],
      ['ข', null],
    ])
  })
})

test('ป้ายชื่ออยู่ตรงที่สองเส้นห่างกันที่สุด มีเส้นเดียวอยู่กลางทาง', () => {
  const middle = straight.geometry[100]![1]
  expect(apartAt(straight, [around])[1]).toBeCloseTo(middle, 0)
  expect(apartAt(straight, [])).toEqual(straight.geometry[100])
})

test('จำผลของเส้นทางเดิมไว้ แต่ชุดสถานีเปลี่ยนต้องหาใหม่', () => {
  const route = northRoute(100)
  const count = (stations: Station[]) => createTrip([route], merged(...stations), { ...settings, startPercent: 80 }).points.length
  expect([count([at(10)]), count([at(10), at(20)]), count([])]).toEqual([1, 2, 0])
})
