import { describe, expect, test } from 'vitest'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import { osmFileSchema, type OsmStation } from '../src/features/stations/domain/schema.ts'
import { convertOverpass, overpassSchema, parseKw, refuseImport } from '../src/features/stations/infrastructure/overpass.ts'
import { station } from './builders.ts'

const node = (tags: Record<string, string>, over = {}) => ({ type: 'node', id: 1, lat: 14.8, lon: 100.65, timestamp: '2026-05-01T00:00:00Z', tags: { amenity: 'charging_station', ...tags }, ...over })
const convert = (elements: unknown[], rejected: string[] = []) => convertOverpass(overpassSchema.parse({ elements }), new Set(rejected))

const many = (n: number, heads = true) => Array.from({ length: n }, () => ({ chargers: heads ? station().chargers : [] }))

describe('แปลงข้อมูล OSM', () => {
  test('tag ครบ', () => {
    const { stations, issues } = convert([
      node({ 'name': 'PEA', 'name:th': 'พีอีเอ', 'operator': 'PEA', 'access': 'customers', 'opening_hours': '24/7', 'capacity': '9', 'socket:type2_combo': '2', 'socket:type2_combo:output': '120 kW', 'socket:type2': 'yes', 'socket:chademo': 'no' }),
    ])
    expect(issues).toEqual([])
    expect(stations).toEqual([
      {
        osmId: 'node/1', name: 'พีอีเอ', operator: 'PEA', lat: 14.8, lng: 100.65, access: 'customer', openHours: '24/7', osmEditedAt: '2026-05-01T00:00:00Z',
        chargers: [{ type: 'DC', connector: 'CCS2', kw: 120, count: 2 }, { type: 'AC', connector: 'Type2', kw: null, count: null }],
      },
    ])
  })
  test('ไม่มีข้อมูลเลยเป็น null ไม่เดาจาก capacity', () => {
    expect(convert([node({ capacity: '4' })]).stations[0]).toMatchObject({ name: null, operator: null, access: null, chargers: [], openHours: null })
  })
  test('way ใช้จุดกลาง และจุดที่ไม่มีพิกัดถูกตัด', () => {
    const way = { type: 'way', id: 7, center: { lat: 15, lon: 101 }, tags: { amenity: 'charging_station' } }
    const r = convert([way, { type: 'relation', id: 8, tags: { amenity: 'charging_station' } }])
    expect(r.stations.map((s) => [s.osmId, s.lat, s.lng, s.osmEditedAt])).toEqual([['way/7', 15, 101, null]])
    expect(r.skipped).toBe(1)
  })
  test('ตัดจุดที่รถยนต์ใช้ไม่ได้ เลิกใช้ หรือเคยปฏิเสธ', () => {
    expect(convert([node({ motorcar: 'no' }), node({ disused: 'yes' }), node({ 'abandoned:amenity': 'charging_station' })]).stations).toEqual([])
    expect(convert([node({})], ['node/1']).stations).toEqual([])
  })
  test('ค่าที่อ่านไม่ออกเป็น null และถูกรายงาน', () => {
    const { stations, issues } = convert([node({ 'access': 'permit', 'socket:type2_combo': '2;4', 'socket:type2_combo:output': '50 kW;120 kW', 'socket:mystery': '1' })])
    expect(stations[0]).toMatchObject({ access: null, chargers: [{ connector: 'CCS2', kw: null, count: null }] })
    expect(issues.map((i) => i.tag).toSorted()).toEqual(['access', 'socket:mystery', 'socket:type2_combo', 'socket:type2_combo:output'])
  })
  test('จำนวนหัวเกิน 20 น่าจะเป็น kW ที่ใส่ผิดช่อง จึงถือว่าไม่รู้จำนวน', () => {
    const { stations, issues } = convert([node({ 'socket:type2_combo': '150', 'socket:type2': '20' })])
    expect(stations[0]?.chargers.map((c) => c.count)).toEqual([null, 20])
    expect(issues.map((i) => i.value)).toEqual(['150'])
  })
  test('เรียงตาม osmId และผ่าน schema ของไฟล์', () => {
    const { stations } = convert([node({}, { id: 9 }), node({}, { id: 3 })])
    expect(stations.map((s) => s.osmId)).toEqual(['node/3', 'node/9'])
    expect(osmFileSchema.safeParse({ license: 'ODbL 1.0, © OpenStreetMap contributors', importedAt: null, osmTimestamp: null, stations }).success).toBe(true)
  })
  test.each([
    ['50 kW', 50], ['50kw', 50], ['7.4 kW', 7.4], ['22000 W', 22], ['50', null], ['50 kVA', null], ['0 kW', null], ['5000 kW', null], [undefined, null],
  ])('กำลัง %s', (text, kw) => {
    expect(parseKw(text)).toBe(kw)
  })
})

describe('ไม่เขียนทับไฟล์เดิม', () => {
  const ok = overpassSchema.parse({ elements: [] })
  test('ลดเกิน 20%, ว่าง หรือ Overpass ตอบไม่ครบ', () => {
    expect(refuseImport(ok, many(100), many(80))).toBeNull()
    expect(refuseImport(ok, many(100), many(79))).toContain('20%')
    expect(refuseImport(ok, [], [])).not.toBeNull()
    expect(refuseImport({ ...ok, remark: 'runtime error' }, [], many(500))).toContain('runtime error')
  })
  test('จำนวนจุดเท่าเดิมแต่ชนิดหัวหายไปมาก', () => {
    expect(refuseImport(ok, many(100), [...many(60), ...many(40, false)])).toContain('จุดที่รู้ชนิดหัว')
  })
})

const osm = (over: Partial<OsmStation> = {}): OsmStation => ({ osmId: 'node/1', name: 'จาก OSM', operator: 'ผู้ให้บริการทดสอบ', lat: 14.8, lng: 100.65, access: null, chargers: [], openHours: null, osmEditedAt: null, ...over })
const keys = (s: Parameters<typeof mergeStations>[0], o: OsmStation[], rejected: string[] = []) => mergeStations(s, o, new Set(rejected)).map((x) => x.key)

describe('รวมสองไฟล์', () => {
  test('คู่ด้วย osmId แม้พิกัดต่างกัน ใช้ข้อมูลที่ตรวจแล้วทั้งจุด', () => {
    const merged = mergeStations([station({ osmId: 'node/1', openHours: null })], [osm({ lat: 15.5, openHours: '24/7' })], new Set())
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({ verified: true, key: 'test-a', openHours: null })
  })
  test('คู่ด้วยระยะไม่เกิน 100 เมตรและผู้ให้บริการเดียวกัน', () => {
    expect(keys([station()], [osm({ lat: 14.8008, operator: 'ผู้ให้บริการ ทดสอบ' })])).toEqual(['test-a'])
    expect(keys([station()], [osm({ lat: 14.802 })])).toEqual(['test-a', 'node/1'])
  })
  test('ผู้ให้บริการต่างกันหรือไม่รู้ ไม่ถือว่าเป็นจุดเดียวกัน', () => {
    expect(keys([station()], [osm({ operator: 'เจ้าอื่น' })])).toHaveLength(2)
    expect(keys([station({ operator: null })], [osm({ operator: null })])).toHaveLength(2)
  })
  test('จุดที่ปิดแล้วไม่แสดงและไม่โผล่กลับมาจาก OSM', () => {
    expect(keys([station({ status: 'closed', osmId: 'node/1' })], [osm()])).toEqual([])
  })
  test('unavailable ยังแสดง และจุดที่ปฏิเสธไม่แสดง', () => {
    expect(keys([station({ status: 'unavailable' })], [])).toEqual(['test-a'])
    expect(keys([], [osm()], ['node/1'])).toEqual([])
    expect(mergeStations([], [osm()], new Set())[0]).toMatchObject({ verified: false, name: 'จาก OSM' })
  })
})
