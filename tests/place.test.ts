import { describe, expect, test } from 'vitest'
import { mergeStations, withPlaces } from '../src/features/stations/domain/merge.ts'
import { createSurroundings, hasFood, kindFromName, type PlaceKind, type Spot } from '../src/features/stations/domain/place.ts'
import type { Station } from '../src/features/stations/domain/schema.ts'
import { canAdd } from '../src/features/stations/domain/usable.ts'
import { chainSpots, osmSpots, shopName, spotKind } from '../src/features/stations/infrastructure/nearby.ts'
import { accessNote, stationWarnings, waitText } from '../src/features/stations/ui/labels.ts'
import type { LngLat } from '../src/shared/geo/distance.ts'
import { beside, station } from './builders.ts'

const HERE: LngLat = [100, 14]
const east = (meters: number): LngLat => {
  const { lng, lat } = beside(0, meters / 1000)
  return [lng, lat]
}
const spot = (kind: Spot['kind'], name: string | null, meters: number): Spot => ({ kind, name, at: east(meters) })

describe('ประเภทสถานที่จากชื่อ', () => {
  test.each<[string, PlaceKind | null]>([
    ['PEA VOLTA บางจาก ชัยบาดาล', 'gas'],
    ['พีทีที สเตชั่น สาขาสระบุรี', 'gas'],
    ['EleX by EGAT Homepro เอกมัย', 'mall'],
    ['โรงแรมบ้านศิริพรรีสอร์ท', 'hotel'],
    ['คอนโดบ้านร่มรื่น', 'condo'],
    ['วัดโบสถ์ อ.สามโคก', 'temple'],
    ['ที่ว่าการจังหวัดสระบุรี', null],
    ['กองทัพเรือ แขวงวัดอรุณ', null],
    ['การไฟฟ้าส่วนภูมิภาค กฟจ.ลพบุรี', 'office'],
    ['EV Station', null],
  ])('%s → %s', (name, kind) => {
    expect(kindFromName(name, null)).toBe(kind)
  })
})

describe('สิ่งที่อยู่รอบจุดชาร์จ', () => {
  const around = createSurroundings([spot('gas', 'PTT', 60), spot('convenience', '7-Eleven', 40), spot('convenience', '7-Eleven', 90), spot('convenience', 'CJ', 100), spot('convenience', 'FamilyMart', 110), spot('cafe', null, 120), spot('cafe', null, 130), spot('food', 'KFC', 160)])
  test('ไม่เกิน 150 ม. ใกล้สุดก่อน ร้านเดิมไม่ซ้ำ และชนิดละไม่เกิน 2', () => {
    expect(around(HERE, null).nearby.map((n) => [n.name, n.meters])).toEqual([
      ['7-Eleven', 40],
      ['CJ', 100],
      [null, 120],
    ])
  })
  test('ไม่รู้ประเภทดูจากสิ่งที่อยู่ติดกัน แต่ถ้ารู้อยู่แล้วไม่เปลี่ยน', () => {
    expect(around(HERE, null).place).toBe('gas')
    expect(around(HERE, 'hotel').place).toBe('hotel')
    expect(createSurroundings([spot('gas', null, 90)])(HERE, null)).toEqual({ place: null, nearby: [] })
  })
})

describe('ร้านจากแหล่งข้อมูล', () => {
  test('ชื่อเดียวกันแม้เขียนต่างกัน', () => {
    expect([shopName('คาเฟ่ อเมซอน'), shopName(undefined, 'Cafe Amazon'), shopName('', 'เซเว่น อีเลฟเว่น'), shopName('7-Eleven'), shopName(undefined, ' ')]).toEqual(['Café Amazon', 'Café Amazon', '7-Eleven', '7-Eleven', null])
  })
  test('อ่านเฉพาะชนิดที่ใช้', () => {
    expect([{ amenity: 'fuel' }, { shop: 'supermarket' }, { amenity: 'fast_food' }, { tourism: 'hotel' }, { amenity: 'pharmacy' }].map(spotKind)).toEqual(['gas', 'mall', 'food', 'hotel', null])
    expect(chainSpots([{ properties: { shop: 'convenience', brand: '7-Eleven' }, geometry: { coordinates: [100, 14] } }, { properties: { shop: 'convenience' }, geometry: null }])).toEqual([{ kind: 'convenience', name: '7-Eleven', at: [100, 14] }])
    expect(osmSpots([{ tags: { 'amenity': 'cafe', 'name': 'Doi', 'name:th': 'ดอย' }, center: { lat: 14, lon: 100 } }])).toEqual([{ kind: 'cafe', name: 'ดอย', at: [100, 14] }])
  })
})

const placed = (place: PlaceKind | null, over: Partial<Station> = {}) =>
  withPlaces(mergeStations([station({ access: null, ...over })], [], new Set()), { license: 'ODbL 1.0, © OpenStreetMap contributors', sources: [], stations: [['test-a', place, [['convenience', '7-Eleven', 40], ['toilet', null, 50]]]] })[0]!

describe('ใครเข้าได้และมีอะไรทำระหว่างรอ', () => {
  test('ปั๊ม ห้าง และร้านสะดวกซื้อ คนทั่วไปเข้าได้ จึงไม่เตือน', () => {
    for (const place of ['gas', 'mall', 'convenience'] as const) {
      expect(accessNote(placed(place))).toBe('คนทั่วไปเข้าได้')
      expect(stationWarnings(placed(place), 'CCS2')).toEqual([])
    }
  })
  test('โรงแรมให้ถามก่อน ไม่รู้ประเภทยังเตือนเหมือนเดิม', () => {
    expect(stationWarnings(placed('hotel'), 'CCS2')).toEqual(['อาจต้องเป็นลูกค้าที่พัก โทรถามก่อน'])
    expect(stationWarnings(placed(null), 'CCS2')).toEqual(['ไม่แน่ใจว่าคนทั่วไปใช้ได้'])
  })
  test('แหล่งข้อมูลบอกว่าใครใช้ได้ มาก่อนการดูจากประเภท', () => {
    expect(stationWarnings(placed('gas', { access: 'restricted' }), 'CCS2')).toEqual(['ไม่เปิดให้คนทั่วไป'])
    expect(accessNote(placed('hotel', { access: 'public' }))).toBe('เปิดให้คนทั่วไป')
  })
  test('Supercharger ที่ไม่เปิดให้ยี่ห้ออื่น บอกว่าเฉพาะรถ Tesla และไม่ใช้จัดแผน', () => {
    const tesla = placed('mall', { operator: 'Tesla', access: 'restricted', chargers: [{ type: 'DC', connector: null, kw: 250, count: 4 }] })
    expect(stationWarnings(tesla, 'CCS2')).toEqual(['เฉพาะรถ Tesla'])
    expect(canAdd(tesla, 'CCS2')).toBe(false)
  })
  test('ข้อความสั้นในการ์ดจุดแวะ และจุดที่มีของกิน', () => {
    expect(waitText(placed('gas'))).toBe('ปั๊มน้ำมัน ใกล้ๆ มี 7-Eleven, ห้องน้ำ')
    expect(waitText({ ...placed(null), nearby: [] })).toBeNull()
    expect([hasFood(placed('office')), hasFood({ place: 'office', nearby: [{ kind: 'toilet', name: null, meters: 9 }] }), hasFood({ place: 'mall', nearby: [] })]).toEqual([true, false, true])
  })
})
