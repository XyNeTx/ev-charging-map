import { describe, expect, test } from 'vitest'
import boundary from '../data/thailand-boundary.json'
import { brandOf } from '../src/features/stations/domain/brand.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import { canUse } from '../src/features/stations/domain/usable.ts'
import type { OpenStation, OsmStation, Station } from '../src/features/stations/domain/schema.ts'
import { CHAINS, convertPlaces, placesSchema } from '../src/features/stations/infrastructure/all-the-places.ts'
import { dataDate, describeChargers, forCar, hoursText, listHeads, pinText, shortWarning, stationWarnings, usableHeads } from '../src/features/stations/ui/labels.ts'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { beside, osmStation, station } from './builders.ts'

const open = (over: Partial<OpenStation> = {}): OpenStation => ({ id: 'alltheplaces/ptt_th/1', source: 'alltheplaces', name: 'PTT ทดสอบ', operator: 'EV Station PluZ', placeName: null, ...beside(10), updatedAt: '2026-12-12T13:32:53Z', ...over })
const keys = (...args: Parameters<typeof mergeStations>) => mergeStations(...args).map((s) => s.key)
const none = new Set<string>()

describe('ผู้ให้บริการสะกดหลายแบบ', () => {
  test.each([
    ['PEA Volta', 'pea'],
    ['Provincial Electricity Authority', 'pea'],
    ['ptt', 'pluz'],
    ['ป.ต.ท.', 'pluz'],
    ['พีที', 'pt'],
    ['EV Station PluZ', 'pluz'],
    ['Elex PT by Egat', 'elex'],
    ['ReverSharger', 'rever'],
    ['ABB Sharge', 'sharge'],
    ['E Anywhere', 'ea'],
    ['Nex Moev', 'nexmoev'],
    ['Galvanic', 'galvanic'],
    ['โรงแรมทดสอบ', 'other'],
  ])('%s → %s', (operator, id) => {
    expect(brandOf({ operator, name: null })).toBe(id)
  })
  test('ไม่มีผู้ให้บริการดูจากชื่อ แต่ถ้ามีไม่เดาจากชื่อปั๊ม', () => {
    expect(brandOf({ operator: null, name: 'PT ปักธงชัย' })).toBe('pt')
    expect(brandOf({ operator: 'REVERSHARGER', name: 'สถานีบริการน้ำมันบางจาก' })).toBe('rever')
    expect(brandOf({ operator: null, name: null })).toBe('other')
  })
})

describe('รวมชุดข้อมูลสถานที่แบบเปิด', () => {
  const near = beside(10.2)
  test('เจ้าเดียวกันในระยะ 300 เมตรถือว่าซ้ำ คนละเจ้าไม่ซ้ำ', () => {
    expect(keys([station({ id: 'a', operator: 'PTT', ...near })], [], none, [open()])).toEqual(['a'])
    expect(keys([station({ id: 'a', operator: 'PEA VOLTA', ...near })], [], none, [open()])).toEqual(['a', 'alltheplaces/ptt_th/1'])
  })
  test('ไม่รู้ผู้ให้บริการถือว่าซ้ำเมื่อใกล้กว่า 150 เมตร', () => {
    const fsq = open({ id: 'foursquare/x', source: 'foursquare' })
    expect(keys([], [osmStation(beside(10.1))], none, [fsq])).toEqual(['node/1'])
    expect(keys([], [osmStation(near)], none, [fsq])).toHaveLength(2)
  })
  test('เจ้าเล็กที่รู้ชื่อไม่ถูกเจ้าอื่นที่อยู่ติดกันซ่อน แต่ชื่อกลางๆ ถือว่าไม่รู้', () => {
    const at = beside(10.05)
    expect(keys([], [], none, [open(), open({ id: 'foursquare/x', source: 'foursquare', operator: 'ChargeNow', ...at })])).toHaveLength(2)
    expect(keys([], [], none, [open(), open({ id: 'foursquare/x', source: 'foursquare', operator: 'EV Station', ...at })])).toHaveLength(1)
  })
  test('จุดที่ปิดแล้วไม่โผล่กลับมา และแหล่งเปิดไม่ซ้ำกันเอง', () => {
    expect(keys([station({ operator: 'PTT', status: 'closed', ...near })], [], none, [open()])).toEqual([])
    expect(keys([], [], none, [open(), open({ id: 'foursquare/x', source: 'foursquare', ...near })])).toEqual(['alltheplaces/ptt_th/1'])
  })
  test('เว็บของปั๊มมาก่อน OSM แต่ใช้หัวชาร์จจาก OSM ได้โดยบอกว่ายังไม่ยืนยัน', () => {
    const blank = osmStation({ operator: 'EV Station Pluz', chargers: [], ...near })
    expect(keys([], [blank], none, [open()])).toEqual(['alltheplaces/ptt_th/1'])
    const [s] = mergeStations([], [osmStation({ osmId: 'node/2', operator: 'PTT', ...near }), blank], none, [open()])
    expect(s && canUse(s, 'CCS2')).toBe(true)
    expect(s && stationWarnings(s, 'CCS2')).toContain('หัวชาร์จมาจาก OpenStreetMap ยังไม่ยืนยัน เช็กในแอปก่อนไป')
    expect(keys([], [osmStation({ operator: 'PTT', access: 'restricted', ...near })], none, [open()])).toEqual(['alltheplaces/ptt_th/1', 'node/1'])
  })
  test('ปั๊มขาเข้ากับขาออกของเจ้าเดียวกันเป็นคนละจุด', () => {
    expect(keys([], [], none, [open(), open({ id: 'alltheplaces/ptt_th/2', ...near })])).toEqual(['alltheplaces/ptt_th/1', 'alltheplaces/ptt_th/2'])
  })
  test('หมุดไม่มีเจ้าของที่ติดกับ Tesla และ Supercharger ที่ยังไม่ตรวจ ต้องเตือนและไม่บอกว่าเปิดให้คนทั่วไป', () => {
    const tesla = station({ id: 'tesla-a', operator: 'Tesla', access: 'restricted', ...beside(10) })
    const bare = osmStation({ operator: null, chargers: [], ...beside(10.02) })
    const [, pin] = mergeStations([tesla], [bare], none)
    expect(pin).toMatchObject({ access: null, caution: 'อยู่ติดที่ชาร์จเฉพาะรถ Tesla น่าจะเป็นหัวเดียวกัน' })
    const cautionOf = (o: OsmStation) => mergeStations([tesla], [o], none)[1]?.caution
    expect(cautionOf({ ...bare, ...beside(10.2) })).toBeNull()
    expect(cautionOf({ ...bare, operator: 'PTT' })).toBeNull()
    expect(cautionOf({ ...bare, name: 'Tesla Supercharger', ...beside(20) })).toContain('เฉพาะรถ Tesla')
    expect(cautionOf({ ...bare, name: 'Tesla Destination Charger', ...beside(20) })).toBeNull()
  })
  test('รายชื่อจากเว็บของเจ้าของนับเป็นยืนยันแล้ว แต่ไม่เดาหัวชาร์จ', () => {
    const [s] = mergeStations([], [], none, [open()])
    expect(s).toMatchObject({ verified: true, chargers: [], access: null, station: { sources: [{ url: 'https://www.pttstation.com' }] } })
    expect(s && dataDate(s)).toBe('ตรวจล่าสุด 12 ธ.ค. 2026')
    expect(s && usableHeads(s, 'CCS2')).toBe('น่าจะมี CCS2')
    expect(s && [listHeads(s, 'CCS2'), listHeads(s, 'CHAdeMO')]).toEqual([null, 'ไม่ทราบชนิดหัว'])
    expect(s && stationWarnings(s, 'CCS2').map((w) => shortWarning(s, w))).toEqual(['ไม่แน่ใจว่าคนทั่วไปใช้ได้', 'น่าจะมี CCS2 ยังไม่ยืนยัน เช็กก่อนไป'])
    expect(s && canUse(s, 'CCS2')).toBe(false)
    // ข้อความของ PluZ แทนข้อความทั่วไป ไม่แสดงซ้อนกัน
    expect(s && stationWarnings(s, 'CCS2')).toEqual(['ไม่แน่ใจว่าคนทั่วไปใช้ได้', 'น่าจะมี CCS2 แต่ยังไม่ยืนยัน บางสาขาอาจมีแค่ Type 2 เช็กในแอปก่อนไป'])
  })
  test('แหล่งเปิดอื่นยังไม่ยืนยัน และบอกว่ามาจากไหน', () => {
    const [s] = mergeStations([], [], none, [open({ id: 'foursquare/x', source: 'foursquare' })])
    expect(s).toMatchObject({ verified: false, chargers: [], access: null })
    expect(s && dataDate(s)).toBe('จาก Foursquare OS Places แก้ล่าสุด 12 ธ.ค. 2026')
  })
})

test('จำนวนหัวนับเฉพาะหัวที่ใช้กับรถได้', () => {
  const s = mergeStations([station({ chargers: [{ type: 'DC', connector: 'CCS2', kw: 50, count: 2 }, { type: 'DC', connector: 'CHAdeMO', kw: 80, count: 2 }] })], [], none)[0]!
  expect([pinText(s), pinText(forCar(s, 'CCS2')), pinText(forCar(s, 'GBT')), pinText(forCar(s, null))]).toEqual(['80 kW · 4 หัว', '50 kW · 2 หัว', '80 kW · 4 หัว', '80 kW · 4 หัว'])
})

test('จุดแถวเขาค้อใช้จัดแผนได้ แต่ต้องเตือนว่าชนิดหัวหรือที่ชาร์จยังไม่ยืนยัน', () => {
  const list = mergeStations(['pea-volta-no-386', 'ptt-khaem-son'].map((id, i) => station({ id, ...beside(i * 20) })), [], none)
  expect(list.map((s) => [canUse(s, 'CCS2'), stationWarnings(s, 'CCS2').length])).toEqual([[true, 1], [true, 1]])
})

const warn = (openHours: string | null) => stationWarnings(mergeStations([station({ openHours })], [], none)[0]!, 'CCS2')

test('เปิดเป็นเวลาต้องเตือน เปิดตลอดหรือไม่รู้ไม่เตือน', () => {
  expect(warn('08:30-16:30')).toEqual(['เปิด 08:30-16:30 นอกเวลานี้ชาร์จไม่ได้'])
  expect(warn('Mo-Su 08:00-16:00; PH off')).toEqual(['เปิด ทุกวัน 08:00-16:00 ปิดวันหยุดราชการ นอกเวลานี้ชาร์จไม่ได้'])
  expect([warn('24/7'), warn(null)]).toEqual([[], []])
  expect(hoursText('Mo-Th,Su 11:00-21:00; Fr-Sa 11:00-22:00')).toBe('จ.-พฤ.,อา. 11:00-21:00; ศ.-ส. 11:00-22:00')
})

test('รู้แค่กำลังตู้ แสดงว่าเป็นของตู้', () => {
  const chargers = [{ type: 'DC' as const, connector: 'CCS2' as const, kw: null, cabinetKw: 120, count: 2 }]
  expect(describeChargers(chargers)).toBe('CCS2 ตู้ 120 kW 2 หัว')
  expect(usableHeads(mergeStations([station({ chargers })], [], none)[0]!, 'CCS2')).toBe('ใช้ได้ 2 หัว ตู้ 120 kW')
  expect(describeChargers([{ type: 'DC', connector: null, kw: 120, count: 2 }])).toBe('DC ไม่ทราบชนิดหัว 120 kW 2 หัว')
})

const feature = (properties: Record<string, unknown>, coordinates: unknown = [100.65, 14.8]) => ({ properties: { ref: '7', 'fuel:electricity': 'yes', ...properties }, geometry: { type: 'Point', coordinates } })

const text = (...chargers: Station['chargers']) => pinText(mergeStations([station({ chargers })], [], none)[0]!)
const head = (type: 'AC' | 'DC', kw: number | null, count: number | null) => ({ type, connector: null, kw, count })

describe('ข้อความใต้หมุด', () => {
  test('บอกหัวที่เร็วที่สุดและจำนวนหัว ไม่รู้ไม่เดา', () => {
    expect(text(head('DC', 50, 2), head('DC', 120, 2), head('AC', 22, 1))).toBe('120 kW · 4 หัว')
    expect(text(head('AC', 22, 2))).toBe('AC 22 kW · 2 หัว')
    expect(text({ ...head('DC', null, 2), cabinetKw: 120 })).toBe('ตู้ 120 kW · 2 หัว')
    expect(text(head('DC', 60, null))).toBe('60 kW')
    expect(text(head('DC', null, null))).toBe('')
    expect(text()).toBe('')
  })
  test('ยังไม่เลือกรถ ไม่เตือนว่าหัวไม่ตรง', () => {
    const [s] = mergeStations([station()], [], none)
    expect([null, 'CHAdeMO' as const].map((c) => stationWarnings(s!, c).length)).toEqual([0, 1])
  })
})

describe('แปลงจาก All the Places', () => {
  const thailand = boundarySchema.parse(boundary).rings
  const convert = (spider: keyof typeof CHAINS, ...features: unknown[]) => convertPlaces(placesSchema.parse({ features }), spider, '2026-12-12T13:32:53Z', thailand)
  test('เอาเฉพาะสาขาที่มีที่ชาร์จและอยู่ในไทย', () => {
    const rows = [feature({ branch: 'สถานีบริการ สาขาทดสอบ' }), feature({ ref: '8', 'fuel:electricity': undefined }), feature({ ref: '9' }, [104.92, 11.56]), feature({ ref: '10' }, null), { properties: { ref: '11', 'fuel:electricity': 'yes' }, geometry: null }]
    expect(convert('ptt_th', ...rows)).toEqual([{ id: 'alltheplaces/ptt_th/7', source: 'alltheplaces', name: 'PTT สาขาทดสอบ', operator: 'EV Station PluZ', placeName: null, lat: 14.8, lng: 100.65, updatedAt: '2026-12-12T13:32:53Z' }])
  })
  test('ชื่อ Shell อ่านง่ายขึ้น', () => {
    expect(convert('shell', feature({ 'addr:city': 'T.NONG HONG A.THUNGSONG', 'addr:street_address': '298 M.7' }))[0]).toMatchObject({ name: 'Shell Nong Hong Thungsong', placeName: '298 M.7' })
  })
})
