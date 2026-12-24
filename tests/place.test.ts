import { describe, expect, test } from 'vitest'
import { mergeStations, withPlaces } from '../src/features/stations/domain/merge.ts'
import { createSurroundings, hasFood, kindFromName, type PlaceKind, type Spot } from '../src/features/stations/domain/place.ts'
import type { Station } from '../src/features/stations/domain/schema.ts'
import { canAdd } from '../src/features/stations/domain/usable.ts'
import { chainSpots, osmSpots, osmVenues, shopName, simpleHours, spotKind } from '../src/features/stations/infrastructure/nearby.ts'
import { accessNote, shopHours, stationWarnings, waitText } from '../src/features/stations/ui/labels.ts'
import type { LngLat } from '../src/shared/geo/distance.ts'
import { beside, station } from './builders.ts'

const HERE: LngLat = [100, 14]
const east = (meters: number): LngLat => {
  const { lng, lat } = beside(0, meters / 1000)
  return [lng, lat]
}
const spot = (kind: Spot['kind'], name: string | null, meters: number, hours: string | null = null): Spot => ({ kind, name, at: east(meters), hours })

describe('ประเภทสถานที่จากชื่อ', () => {
  test.each<[string, PlaceKind | null]>([
    ['PEA VOLTA บางจาก ชัยบาดาล', 'gas'],
    ['พีทีที สเตชั่น สาขาสระบุรี', 'gas'],
    ['EleX by EGAT Homepro เอกมัย', 'mall'],
    ['โรงแรมบ้านศิริพรรีสอร์ท', 'hotel'],
    ['คอนโดบ้านร่มรื่น', 'condo'],
    ['โรงแรมทวินโลตัส', 'hotel'],
    ['PTT ย่านยาว มหาวิทยาลัยเทคโนโลยีราชมงคลสุวรรณภูมิ', 'school'],
    ['วัดโบสถ์ อ.สามโคก', 'temple'],
    ['ที่ว่าการจังหวัดสระบุรี', null],
    ['กองทัพเรือ แขวงวัดอรุณ', null],
    ['การไฟฟ้าส่วนภูมิภาค กฟจ.ลพบุรี', 'office'],
    ['EV Station', null],
  ])('%s → %s', (name, kind) => {
    expect(kindFromName(name, null)).toBe(kind)
  })
})

const hoursOf = (...spots: Spot[]) => createSurroundings(spots)(HERE, null).nearby.map((n) => [n.name, n.meters, n.hours])

describe('สิ่งที่อยู่รอบจุดชาร์จ', () => {
  const around = createSurroundings([spot('gas', 'PTT', 60), spot('convenience', '7-Eleven', 40), spot('convenience', '7-Eleven', 90), spot('convenience', 'CJ', 100), spot('convenience', 'FamilyMart', 110), spot('cafe', null, 120), spot('cafe', null, 130), spot('food', 'KFC', 160)])
  test('ไม่เกิน 150 ม. ใกล้สุดก่อน ร้านเดิมไม่ซ้ำ และชนิดละไม่เกิน 2', () => {
    expect(around(HERE, null).nearby.map((n) => [n.name, n.meters])).toEqual([
      ['7-Eleven', 40],
      ['CJ', 100],
      [null, 120],
    ])
  })
  test('แค่อยู่ใกล้ถือเป็นการเดา ไม่ใช่หลักฐาน', () => {
    expect(around(HERE, null)).toMatchObject({ place: 'gas', sure: false })
    expect(around(HERE, 'hotel')).toMatchObject({ place: 'hotel', sure: true })
    expect(createSurroundings([spot('gas', null, 90)])(HERE, null)).toEqual({ place: null, sure: false, nearby: [] })
  })
  test('หลักฐาน: อยู่ในแปลงของปั๊มหรือห้าง หรือปั๊มเป็นเจ้าเดียวกับหัวชาร์จ', () => {
    const square = [east(-20), [HERE[0], HERE[1] + 0.001], east(20), [HERE[0], HERE[1] - 0.001], east(-20)] as LngLat[]
    const inMall = createSurroundings([spot('gas', 'PTT', 60)], [{ kind: 'mall', rings: [square] }])
    expect(inMall(HERE, null)).toMatchObject({ place: 'mall', sure: true })
    expect(inMall(east(30), null)).toMatchObject({ place: 'gas', sure: false })
    expect(around(HERE, null, 'EV Station PluZ')).toMatchObject({ place: 'gas', sure: true })
    expect(around(HERE, null, 'Shell Recharge')).toMatchObject({ place: 'gas', sure: false })
  })
  test('ร้านไม่มีชื่อที่อยู่ตรงเดียวกับร้านที่มีชื่อ ไม่ขึ้นซ้ำ', () => {
    expect(createSurroundings([spot('cafe', null, 50), spot('cafe', 'Starbucks', 55)])(HERE, null).nearby).toEqual([{ kind: 'cafe', name: 'Starbucks', meters: 55, hours: null }])
  })
  test('ร้านเดียวกันจากสองแหล่งใน 15 ม. ใช้เวลาจากอันที่รู้', () => {
    expect(hoursOf(spot('cafe', 'Starbucks', 50), spot('cafe', 'Starbucks', 60, '08:00-22:00'))).toEqual([['Starbucks', 50, '08:00-22:00']])
    expect(hoursOf(spot('cafe', null, 50, '24/7'), spot('cafe', 'Starbucks', 55))).toEqual([['Starbucks', 55, '24/7']])
  })
  test('ร้านชื่อเดียวกันคนละฝั่งของจุดชาร์จ ไม่แบ่งเวลากัน', () => {
    expect(hoursOf(spot('cafe', 'Starbucks', 40), spot('cafe', 'Starbucks', -45, '24/7'))).toEqual([['Starbucks', 40, null]])
    expect(hoursOf(spot('cafe', 'Starbucks', 55), spot('cafe', null, -55, '24/7'))).toEqual([['Starbucks', 55, null]])
  })
  test('ร้านไม่มีชื่อที่อยู่ใกล้สองร้าน ไม่รู้ว่าเป็นเวลาของร้านไหน', () => {
    expect(hoursOf(spot('cafe', 'Starbucks', 50), spot('cafe', null, 60, '24/7'), spot('cafe', 'Doi', 70))).toEqual([
      ['Starbucks', 50, null],
      ['Doi', 70, null],
    ])
  })
  test('เวลาขัดกันไม่เดา และไม่ยืมเวลาของร้านอื่น', () => {
    expect(hoursOf(spot('cafe', 'Starbucks', 50, '08:00-20:00'), spot('cafe', 'Starbucks', 55, '08:00-22:00'))).toEqual([['Starbucks', 50, null]])
    expect(hoursOf(spot('cafe', 'Starbucks', 50), spot('cafe', 'Starbucks', 90, '08:00-22:00'), spot('food', null, 50, '24/7'), spot('cafe', 'Doi', 52, '09:00-17:00'))).toEqual([
      ['Starbucks', 50, null],
      [null, 50, '24/7'],
      ['Doi', 52, '09:00-17:00'],
    ])
  })
})

describe('ร้านจากแหล่งข้อมูล', () => {
  test('แปลงจาก OSM ใช้เฉพาะรูปปิดของปั๊มและร้าน', () => {
    const line = [0, 1, 2, 0].map((i) => ({ lat: 14 + (i % 2), lon: 100 + i }))
    const ring = [[100, 14], [101, 15], [102, 14], [100, 14]]
    expect(osmVenues({ elements: [{ tags: { amenity: 'fuel' }, geometry: line }, { tags: { shop: 'mall' }, members: [{ role: 'outer', geometry: line }, { role: 'outer', geometry: line.slice(0, 3) }] }, { tags: { amenity: 'cafe' }, geometry: line }] })).toEqual([
      { kind: 'gas', rings: [ring] },
      { kind: 'mall', rings: [ring] },
    ])
  })
  test('ชื่อเดียวกันแม้เขียนต่างกัน', () => {
    expect([shopName('คาเฟ่ อเมซอน'), shopName(undefined, 'Cafe Amazon'), shopName('', 'เซเว่น อีเลฟเว่น'), shopName('7-Eleven'), shopName(undefined, ' ')]).toEqual(['Café Amazon', 'Café Amazon', '7-Eleven', '7-Eleven', null])
  })
  test('อ่านเฉพาะชนิดที่ใช้', () => {
    expect([{ amenity: 'fuel' }, { shop: 'supermarket' }, { amenity: 'fast_food' }, { tourism: 'hotel' }, { amenity: 'pharmacy' }].map(spotKind)).toEqual(['gas', 'mall', 'food', 'hotel', null])
    expect(chainSpots([{ properties: { shop: 'convenience', brand: '7-Eleven' }, geometry: { coordinates: [100, 14] } }, { properties: { shop: 'convenience' }, geometry: null }])).toEqual([{ kind: 'convenience', name: '7-Eleven', at: [100, 14], hours: null }])
    expect(osmSpots([{ tags: { 'amenity': 'cafe', 'name': 'Doi', 'name:th': 'ดอย' }, center: { lat: 14, lon: 100 } }])).toEqual([{ kind: 'cafe', name: 'ดอย', at: [100, 14], hours: null }])
    expect(osmSpots([{ tags: { amenity: 'cafe', opening_hours: 'Mo-Su 07:00-19:00' }, lat: 14, lon: 100 }])[0]?.hours).toBe('07:00-19:00')
  })
  test.each<[string | undefined, string | null]>([
    ['Mo-Su 08:00-22:00', '08:00-22:00'],
    ['08:00-22:00', '08:00-22:00'],
    ['17:00-02:00', '17:00-02:00'],
    ['24/7', '24/7'],
    ['Mo-Su 00:00-24:00', '24/7'],
    ['00:00-23:59', '24/7'],
    ['Mo-Fr 08:00-17:00; Sa 09:00-12:00', null],
    ['Mo-Su 08:00-22:00; PH off', null],
    ['Mo-Fr 08:00-17:00', null],
    ['08:00-12:00,13:00-17:00', null],
    ['8:00-22:00', null],
    ['08:00-25:00', null],
    ['00:00-00:00', null],
    ['sunrise-sunset', null],
    [undefined, null],
  ])('เวลาเปิด %s → %s', (value, hours) => {
    expect(simpleHours(value)).toBe(hours)
  })
})

const placed = (place: PlaceKind | null, over: Partial<Station> = {}, sure = true) =>
  withPlaces(mergeStations([station({ access: null, ...over })], [], new Set()), { license: 'ODbL 1.0, © OpenStreetMap contributors', sources: [], stations: [['test-a', place, sure, [['convenience', '7-Eleven', 40, '24/7'], ['toilet', null, 50, null]]]] })[0]!

describe('ใครเข้าได้และมีอะไรทำระหว่างรอ', () => {
  test('ปั๊ม ห้าง และร้านสะดวกซื้อ คนทั่วไปเข้าได้ จึงไม่เตือน', () => {
    for (const place of ['gas', 'mall', 'convenience'] as const) {
      expect(accessNote(placed(place))).toBe('คนทั่วไปเข้าได้')
      expect(stationWarnings(placed(place), 'CCS2')).toEqual([])
    }
  })
  test('เดาว่าอยู่ติดปั๊ม ไม่บอกว่าคนทั่วไปเข้าได้', () => {
    const s = placed('gas', {}, false)
    expect(accessNote(s)).toBe('ไม่แน่ใจว่าคนทั่วไปใช้ได้')
    expect(stationWarnings(s, 'CCS2')).toEqual(['ไม่แน่ใจว่าคนทั่วไปใช้ได้'])
    expect(waitText(s)).toBe('ติดกับปั๊มน้ำมัน ใกล้ๆ มี 7-Eleven, ห้องน้ำ')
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
  test('เวลาเปิดของร้านจากไฟล์', () => {
    expect(placed('gas').nearby.map((n) => n.hours)).toEqual(['24/7', null])
    expect([shopHours('24/7'), shopHours('08:00-22:00')]).toEqual(['เปิดตลอด 24 ชม.', 'เปิด 08:00-22:00'])
  })
  test('ข้อความสั้นในการ์ดจุดแวะ และจุดที่มีของกิน', () => {
    expect(waitText(placed('gas'))).toBe('ปั๊มน้ำมัน ใกล้ๆ มี 7-Eleven, ห้องน้ำ')
    expect(waitText({ ...placed(null), nearby: [] })).toBeNull()
    expect([hasFood(placed('office')), hasFood({ place: 'office', sure: true, nearby: [{ kind: 'toilet', name: null, meters: 9, hours: null }] }), hasFood({ place: 'office', sure: true, nearby: [{ kind: 'mall', name: 'MUJI', meters: 9, hours: null }] }), hasFood({ place: 'mall', sure: true, nearby: [] })]).toEqual([true, false, false, true])
  })
})
