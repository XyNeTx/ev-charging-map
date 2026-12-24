import { describe, expect, test } from 'vitest'
import boundary from '../data/thailand-boundary.json'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { stationSchema } from '../src/features/stations/domain/schema.ts'
import { validateData } from '../src/features/stations/domain/validate.ts'
import { distanceKm, insideRings } from '../src/shared/geo/distance.ts'
import { candidate, station } from './builders.ts'

const thailand = boundarySchema.parse(boundary).rings
const run = (stations = [station()], candidates = [candidate()]) => validateData({ stations, candidates, vehicles: [], open: [], thailand, now: new Date('2026-12-24T00:00:00Z') })

describe('schema', () => {
  test('ค่า null ที่แปลว่าไม่รู้ผ่านได้', () => {
    const s = station({ operator: null, access: null, openHours: null, chargers: [{ type: 'DC', connector: null, kw: null, count: null }] })
    expect(stationSchema.safeParse(s).success).toBe(true)
  })
  test.each([
    ['count เป็น 0', { chargers: [{ type: 'DC', connector: 'CCS2', kw: 50, count: 0 }] }],
    ['เวลาไม่มี timezone', { ownerVerifiedAt: '2026-12-01T09:00:00' }],
    ['ไม่มี source', { sources: [] }],
    ['id มีตัวใหญ่', { id: 'Lopburi' }],
    ['osmId ผิดรูปแบบ', { osmId: '123' }],
    ['field ที่ไม่รู้จัก', { conector: 'CCS2' }],
    ['ชื่อว่าง', { name: ' ' }],
  ])('ไม่รับ: %s', (_, over) => {
    expect(stationSchema.safeParse({ ...station(), ...over }).success).toBe(false)
  })
})

describe('validateData', () => {
  test('ข้อมูลปกติไม่มีข้อผิดหรือคำเตือน', () => {
    expect(run()).toEqual({ errors: [], warnings: [] })
  })
  test('วันที่ตรวจในอนาคต และการเข้าใช้ที่ไม่มีแหล่ง', () => {
    const [source] = station().sources
    const all = { ...source!, supports: ['coordinates' as const, 'chargers' as const, 'access' as const] }
    expect(run([station({ sources: [{ ...all, checkedAt: '2027-01-05T00:00:00Z' }] })]).errors).toEqual(['stations: test-a วันที่ตรวจอยู่ในอนาคต'])
    expect(run([station({ sources: [{ ...all, supports: ['coordinates', 'chargers'] }] })]).errors).toEqual(['stations: test-a ไม่มีแหล่งยืนยันว่าใครใช้ได้'])
  })
  test('id และ osmId ซ้ำ', () => {
    const { errors } = run([station({ osmId: 'node/1' }), station({ osmId: 'node/1', lat: 15.5 })])
    expect(errors).toEqual(['stations: id ซ้ำ test-a', 'stations: osmId ซ้ำ node/1'])
  })
  test('osmId เป็น null หลายจุดไม่นับว่าซ้ำ', () => {
    expect(run([station(), station({ id: 'test-b', lat: 15.5 })]).errors).toEqual([])
  })
  test('สลับ lat กับ lng', () => {
    expect(run([station({ lat: 10.65, lng: 14.8 })]).errors[0]).toContain('นอกประเทศไทย')
  })
  test('ชุดข้อมูลสถานที่แบบเปิดต้องอยู่ในไทยและ id ไม่ซ้ำ', () => {
    const spot = { id: 'overture/1', lat: 14.8, lng: 100.65 }
    const { errors } = validateData({ stations: [], candidates: [], vehicles: [], open: [spot, { ...spot, lat: 11.56, lng: 104.92 }], thailand, now: new Date()  })
    expect(errors).toHaveLength(2)
  })
  test('ต้องมีแหล่งยืนยันพิกัด, chargers, การเข้าใช้ และ status', () => {
    const sources = station().sources.map((s) => ({ ...s, supports: ['name' as const] }))
    expect(run([station({ sources, status: 'closed' })]).errors).toHaveLength(4)
    expect(run([station({ sources, chargers: [], access: null })]).errors).toHaveLength(1)
  })
  test('ใกล้กันไม่ถึง 100 เมตรแค่เตือน', () => {
    const r = run([station(), station({ id: 'test-b', lat: 14.8005 })])
    expect(r.errors).toEqual([])
    expect(r.warnings).toHaveLength(1)
  })
  test('จุดเดียวกันอยู่ทั้ง stations และ candidates', () => {
    expect(run([station({ osmId: 'way/9' })], [candidate({ osmId: 'way/9' })]).errors).toHaveLength(1)
    expect(run([station()], [candidate({ lat: 14.8, lng: 100.65 })]).warnings).toHaveLength(1)
  })
})

describe('พิกัด', () => {
  test.each([
    ['กรุงเทพ', 100.52, 13.76, true],
    ['ภูเก็ต', 98.39, 7.89, true],
    ['เกาะสมุย', 100.06, 9.53, true],
    ['แม่สาย', 99.88, 20.43, true],
    ['เบตง', 101.07, 5.77, true],
    ['เวียงจันทน์ชั้นใน', 102.7, 18.1, false],
    ['พนมเปญ', 104.92, 11.56, false],
  ])('%s', (_, lng, lat, inside) => {
    expect(insideRings([lng, lat], thailand)).toBe(inside)
  })
  test('ระยะเส้นตรง 1 องศา lat ราว 111 กม.', () => {
    expect(distanceKm([100, 14], [100, 15])).toBeCloseTo(111.2, 1)
  })
})
