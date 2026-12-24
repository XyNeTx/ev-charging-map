import { describe, expect, test } from 'vitest'
import { activeFilters, brandChoices, filterStations, NO_NEAR_FILTER, type NearFilter } from '../src/features/planning/application/near-filter.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { Charger, Station } from '../src/features/stations/domain/schema.ts'
import { beside, osmStation, station } from './builders.ts'

const dc = (kw: number | null, count: number | null, over: Partial<Charger> = {}): Charger => ({ type: 'DC', connector: 'CCS2', kw, count, ...over })
const ac = (kw: number, count: number): Charger => ({ type: 'AC', connector: 'Type2', kw, count })
const at = (id: string, km: number, over: Partial<Station>) => station({ id, ...beside(km), ...over })

const stations = mergeStations(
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
const left = (over: Partial<NearFilter>, connector: 'CCS2' | null = 'CCS2') => filterStations(stations, { ...NO_NEAR_FILTER, ...over }, connector).map((s) => s.key)

describe('ตัวกรองหน้าใกล้ฉัน', () => {
  test('ไม่กรองอะไรเห็นทุกจุด รวมจุดที่ใช้ไม่ได้', () => {
    expect(left({})).toHaveLength(7)
    expect(left({ reachable: true })).toHaveLength(7)
  })
  test('ชนิดหัวเลือกได้หลายแบบ เห็นจุดที่ตรงอย่างน้อยหนึ่งแบบ', () => {
    expect(left({ heads: ['car'] })).toEqual(['fast', 'slow', 'cabinet', 'node/9'])
    expect(left({ heads: ['unknown'] })).toEqual(['unknown'])
    expect(left({ heads: ['ac', 'unknown'] })).toEqual(['slow', 'hotel', 'unknown'])
  })
  test('ความเร็วและจำนวนหัวดูจากหัวแบบที่เลือก ไม่รู้ค่าไม่ผ่าน', () => {
    expect(left({ minKw: 100 })).toEqual(['fast', 'cabinet', 'closed'])
    expect(left({ minKw: 100, heads: ['car'] })).toEqual(['fast', 'cabinet'])
    expect(left({ minHeads: 4 })).toEqual(['fast', 'slow', 'closed'])
    expect(left({ minHeads: 4, heads: ['car'] })).toEqual(['fast'])
    expect(left({ minHeads: 4, heads: ['ac'] })).toEqual(['slow'])
  })
  test('ผู้ให้บริการ สถานที่ เวลา และการยืนยัน ใช้พร้อมกันได้', () => {
    expect(left({ brands: ['pea', 'termfai'] })).toEqual(['slow', 'cabinet', 'hotel'])
    expect(left({ places: ['mall'] })).toEqual(['slow'])
    expect(left({ allDay: true })).toEqual(['fast'])
    expect(left({ verified: true })).not.toContain('node/9')
    expect(left({ brands: ['pea'], minKw: 100, verified: true })).toEqual(['cabinet'])
  })
  test('ปั๊มจากชุดข้อมูล All the Places นับเป็นปั๊มน้ำมัน', () => {
    const pumps = mergeStations([], [], new Set(), [{ id: 'alltheplaces/ptt_th/1', source: 'alltheplaces', name: 'PTT ทดสอบ', operator: 'EV Station PluZ', placeName: null, ...beside(5), updatedAt: '2026-12-12T00:00:00Z' }])
    expect(filterStations(pumps, { ...NO_NEAR_FILTER, places: ['gas'] }, null)).toHaveLength(1)
    expect(filterStations(pumps, { ...NO_NEAR_FILTER, places: ['mall'] }, null)).toHaveLength(0)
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
