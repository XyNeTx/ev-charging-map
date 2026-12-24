import { describe, expect, test } from 'vitest'
import { activeFilters, brandChoices, filterStations, NO_NEAR_FILTER, type NearFilter } from '../src/features/planning/application/near-filter.ts'
import { mergeStations, withPlaces } from '../src/features/stations/domain/merge.ts'
import type { Charger, Station } from '../src/features/stations/domain/schema.ts'
import { beside, osmStation, station } from './builders.ts'

const dc = (kw: number | null, count: number | null, over: Partial<Charger> = {}): Charger => ({ type: 'DC', connector: 'CCS2', kw, count, ...over })
const ac = (kw: number, count: number): Charger => ({ type: 'AC', connector: 'Type2', kw, count })
const at = (id: string, km: number, over: Partial<Station>) => station({ id, ...beside(km), ...over })

const merged = mergeStations(
  [
    at('fast', 10, { chargers: [dc(150, 4)], operator: 'EV Station PluZ', openHours: '24/7' }),
    at('slow', 20, { chargers: [dc(50, 1), ac(22, 6)], operator: 'PEA VOLTA', placeType: 'mall' }),
    at('cabinet', 30, { chargers: [dc(null, 2, { cabinetKw: 120 })], operator: 'PEA VOLTA', placeType: 'other' }),
    at('hotel', 40, { chargers: [ac(3.7, 2)], operator: 'Termfai', placeType: 'other' }),
    at('unknown', 50, { chargers: [], operator: 'EV Station PluZ' }),
    at('closed', 60, { chargers: [dc(150, 4)], access: 'restricted', placeType: 'other' }),
  ],
  [osmStation({ osmId: 'node/9', ...beside(70), chargers: [dc(null, null)] })],
  new Set(),
)
const stations = withPlaces(merged, {
  license: 'ODbL 1.0, © OpenStreetMap contributors',
  sources: [],
  stations: [
    ['fast', 'gas', true, [['convenience', '7-Eleven', 40, null]]],
    ['slow', 'mall', true, []],
    ['cabinet', 'gas', false, [['toilet', null, 20, null]]],
    ['hotel', 'hotel', true, []],
  ],
})
const left = (over: Partial<NearFilter>, connector: 'CCS2' | null = 'CCS2') => filterStations(stations, { ...NO_NEAR_FILTER, ...over }, connector).map((s) => s.key)

describe('ตัวกรองหน้าใกล้ฉัน', () => {
  test('ปกติซ่อนเฉพาะจุดที่มีแต่ AC จุดที่ไม่รู้หัวยังเห็น', () => {
    const shown = ['fast', 'slow', 'cabinet', 'unknown', 'closed', 'node/9']
    expect(left({})).toEqual(shown)
    expect(left({ reachable: true })).toEqual(shown)
    expect(left({}, null)).toEqual(shown)
  })
  test('ชนิดหัวเลือกได้หลายแบบ เห็นจุดที่ตรงอย่างน้อยหนึ่งแบบ', () => {
    expect(left({ heads: ['car'] })).toEqual(['fast', 'slow', 'cabinet', 'node/9'])
    expect(left({ heads: ['unknown'] })).toEqual(['unknown'])
    expect(left({ heads: ['ac', 'unknown'] })).toEqual(['slow', 'hotel', 'unknown'])
  })
  test('ความเร็วและจำนวนหัวดูจากหัวแบบที่เลือก ไม่รู้ค่าไม่ผ่าน', () => {
    expect(left({ minKw: 100 })).toEqual(['fast', 'cabinet', 'closed'])
    expect(left({ minKw: 100, heads: ['car'] })).toEqual(['fast', 'cabinet'])
    expect(left({ minHeads: 4 })).toEqual(['fast', 'closed'])
    expect(left({ minHeads: 4, heads: ['car'] })).toEqual(['fast'])
    expect(left({ minHeads: 4, heads: ['ac'] })).toEqual(['slow'])
  })
  test('ไม่รู้ชนิดหัว กรองความเร็วและจำนวนหัวได้', () => {
    const mixed = mergeStations([at('tower', 10, { chargers: [dc(null, 4, { connector: null, cabinetKw: 120 })] }), at('both', 20, { chargers: [dc(50, 1), dc(150, 4, { connector: null })] })], [], new Set())
    const keys = (over: Partial<NearFilter>) => filterStations(mixed, { ...NO_NEAR_FILTER, ...over }, 'CCS2').map((s) => s.key)
    expect(keys({ heads: ['unknown'], minKw: 100 })).toEqual(['tower'])
    expect(keys({ heads: ['unknown'], minHeads: 4 })).toEqual(['tower'])
    // รู้แล้วว่ามีหัวตรงกับรถ จึงดูแค่หัวนั้น
    expect(keys({ heads: ['car', 'unknown'], minKw: 100 })).toEqual(['tower'])
  })
  test('ผู้ให้บริการ สถานที่ เวลา และการยืนยัน ใช้พร้อมกันได้', () => {
    expect(left({ brands: ['pea', 'termfai'] })).toEqual(['slow', 'cabinet'])
    expect(left({ brands: ['pea', 'termfai'], heads: ['ac'] })).toEqual(['slow', 'hotel'])
    expect(left({ places: ['mall'] })).toEqual(['slow'])
    expect(left({ places: ['gas', 'hotel'] })).toEqual(['fast'])
    expect(left({ allDay: true })).toEqual(['fast'])
    expect(left({ verified: true })).not.toContain('node/9')
    expect(left({ brands: ['pea'], minKw: 100, verified: true })).toEqual(['cabinet'])
  })
  test('ของกินใกล้ๆ รวมห้างที่ไม่มีร้านแยก แต่ไม่รวมห้องน้ำอย่างเดียว', () => {
    expect(left({ food: true })).toEqual(['fast', 'slow'])
    expect(left({ food: true, places: ['gas', 'hotel'] })).toEqual(['fast'])
  })
  test('ยังไม่เลือกรถ กรองตามรถไม่ได้', () => {
    expect(left({ heads: ['car'] }, null)).toEqual([])
    expect(left({ heads: ['ac'] }, null)).toEqual(['slow', 'hotel'])
  })
  test('นับเรื่องที่กรอง ไม่ใช่จำนวนตัวเลือก', () => {
    expect(activeFilters(NO_NEAR_FILTER)).toBe(0)
    expect(activeFilters({ ...NO_NEAR_FILTER, reachable: true, brands: ['pea', 'ea'], minKw: 50 })).toBe(3)
  })
})

test('ผู้ให้บริการเรียงตามจำนวนจุด เจ้าที่ไม่รู้จักอยู่ท้าย', () => {
  const choices = brandChoices(stations)
  expect(choices.slice(0, 2).map((b) => [b.id, b.stations])).toEqual([
    ['pluz', 2],
    ['pea', 2],
  ])
  expect(choices.at(-1)).toMatchObject({ id: 'other', name: 'เจ้าอื่นและไม่ทราบ' })
})
