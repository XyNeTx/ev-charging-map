import { readFileSync } from 'node:fs'
import { describe, expect, test, vi } from 'vitest'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { osmPlacesFileSchema, placesFileSchema } from '../src/features/places/domain/schema.ts'
import { insideRings } from '../src/shared/geo/distance.ts'
import { nearestArea } from '../src/features/places/domain/area.ts'
import { convertPlaces } from '../src/features/places/infrastructure/osm-places.ts'
import { geocode } from '../src/features/places/infrastructure/photon.ts'
import { buildIndex, buildLandmarkIndex, exactPlaces, placeLabel, searchPlaces } from '../src/features/places/domain/search.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const file = placesFileSchema.parse(read('../data/places.json'))
const index = buildIndex(file)
const first = (q: string) => searchPlaces(index, q)[0]

describe('places.json', () => {
  test('มีครบ 77 จังหวัด 928 อำเภอ และพิกัดอยู่ในไทยทุกแถว', () => {
    const { rings } = boundarySchema.parse(read('../data/thailand-boundary.json'))
    expect(file.places.filter((p) => p[3] === 'province')).toHaveLength(77)
    expect(file.districts).toHaveLength(928)
    // เส้นเขตประเทศแบบย่อไม่ครอบคลุมเกาะเหล่านี้ พิกัดมาจากแหล่งทางการ
    expect(file.places.filter((p) => !insideRings([p[5], p[4]], rings)).map((p) => p[0])).toEqual(['เกาะสีชัง', 'ท่าเทววงษ์', 'เกาะหมาก', 'เกาะเต่า'])
  })
})

describe('ค้นหาชื่อ', () => {
  test.each([
    ['กทม', 'กรุงเทพ'],
    ['กทม.', 'กรุงเทพ'],
    ['กรุงเทพฯ', 'กรุงเทพ'],
    ['bangkok', 'กรุงเทพ'],
    ['โคราช', 'นครราชสีมา'],
    ['อยุธยา', 'พระนครศรีอยุธยา'],
    ['อ.ปาย', 'ปาย'],
    ['อ. ปาย', 'ปาย'],
    ['chiang mai', 'เชียงใหม่'],
    ['Chiangmai', 'เชียงใหม่'],
    ['จังหวัดเลย', 'เลย'],
    ['เมืองเลย', 'เลย'],
    ['เมืองปาน', 'เมืองปาน'],
    ['หาดใหญ่', 'หาดใหญ่'],
    ['เขาค้อ', 'เขาค้อ'],
    ['อุบล', 'อุบลราชธานี'],
    ['เพชรบูรณ์', 'เพชรบูรณ์'],
  ])('%s → %s', (q, name) => {
    expect(first(q)?.name).toBe(name)
  })
  test('จังหวัดมาก่อนอำเภอ และอำเภอมาก่อนตำบลเมื่อตรงเท่ากัน', () => {
    const [a, b] = searchPlaces(index, 'ลพบุรี')
    expect(a?.detail).toBe('ตัวเมืองลพบุรี')
    expect(b?.name).not.toBe(a?.name)
  })
  test('ชื่อซ้ำแยกได้ด้วยจังหวัด', () => {
    const same = searchPlaces(index, 'บ้านใหม่', 50).filter((p) => p.name === 'บ้านใหม่')
    expect(same.length).toBeGreaterThan(3)
    expect(new Set(same.map((p) => p.detail)).size).toBe(same.length)
  })
  test.each(['', '   ', '.', 'zzzzz', '<b>', '(', '\\', '🙂'])('ไม่เจอและไม่พัง: %j', (q) => {
    expect(searchPlaces(index, q)).toEqual([])
  })
  test('จำกัดจำนวน', () => {
    expect(searchPlaces(index, 'บ้าน')).toHaveLength(12)
  })
})

/** รูปแบบคำตอบตามเอกสารของ Photon เขียนเอง ไม่ได้บันทึกจาก server จริง */
const photon = (properties: Record<string, string>) => ({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [100.62, 14.8] }, properties }] })
const reply = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }))
const baseUrl = 'https://geo.test/api/'

describe('geocode', () => {
  test('ส่งคำค้นและจำกัดในไทย', async () => {
    const fetcher = reply(photon({ name: 'โรงแรมทดสอบ', city: 'ลพบุรี', state: 'ลพบุรี', countrycode: 'TH' }))
    expect(await geocode(' โรงแรม ทดสอบ ', { baseUrl, fetcher })).toEqual([{ name: 'โรงแรมทดสอบ', detail: 'ลพบุรี', at: [100.62, 14.8] }])
    const url = fetcher.mock.calls[0]?.[0]
    if (!(url instanceof URL)) throw new Error('ต้องเรียกด้วย URL')
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'โรงแรม ทดสอบ', limit: '8', countrycode: 'TH', lang: 'default' })
  })
  test('ตัดผลนอกไทยและผลที่ไม่มีชื่อ', async () => {
    expect(await geocode('x', { baseUrl, fetcher: reply(photon({ name: 'x', countrycode: 'LA' })) })).toEqual([])
    expect(await geocode('x', { baseUrl, fetcher: reply(photon({ countrycode: 'TH' })) })).toEqual([])
  })
  test('คำว่างไม่เรียกบริการ', async () => {
    const fetcher = reply({})
    expect(await geocode('  ', { baseUrl, fetcher })).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })
  test.each([
    [429, {}, 'rate-limited'],
    [500, {}, 'http'],
    [200, { nope: 1 }, 'bad-response'],
  ])('HTTP %i → %s', async (status, body, failure) => {
    await expect(geocode('x', { baseUrl, fetcher: reply(body, status) })).rejects.toMatchObject({ failure })
  })
  test('ไม่มีเน็ต และผู้ใช้ยกเลิก', async () => {
    const down = vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch') })
    await expect(geocode('x', { baseUrl, fetcher: down })).rejects.toMatchObject({ failure: 'offline' })
    await expect(geocode('x', { baseUrl, fetcher: down, signal: AbortSignal.abort() })).rejects.toMatchObject({ failure: 'aborted' })
  })
})

describe('ชื่อที่ตรงทั้งคำ', () => {
  test('ชื่อไม่ซ้ำได้ที่เดียว ชื่อบางส่วนไม่นับ', () => {
    expect(exactPlaces(index, 'ชัยบาดาล').map((p) => p.name)).toEqual(['ชัยบาดาล'])
    for (const q of ['กทม', 'กรุงเทพ', 'กรุงเทพมหานคร']) expect(exactPlaces(index, q).map((p) => p.name)).toEqual(['กรุงเทพ'])
    expect(exactPlaces(index, 'ชัยบาดา')).toEqual([])
    expect(exactPlaces(index, '')).toEqual([])
  })
  test('ชื่อเต็มเลือกได้ที่เดียวเสมอ ทุกแถวใน places.json', () => {
    const labels = index.map((e) => placeLabel(e.place))
    expect(new Set(labels).size).toBe(labels.length)
    const twice = index.find((e) => exactPlaces(index, e.place.name).length > 1)
    expect(exactPlaces(index, placeLabel(twice!.place))).toEqual([twice!.place])
  })
})

describe('พิมพ์แบบที่อยู่', () => {
  test.each([
    ['อ.ชัยบาดาล จ.ลพบุรี', 'ชัยบาดาล'],
    ['อำเภอชัยบาดาล จังหวัดลพบุรี', 'ชัยบาดาล'],
    ['อำเภอเมืองลพบุรี', 'ลพบุรี'],
    ['อ.เมือง จ.ลพบุรี', 'ลพบุรี'],
    ['ต.ลำนารายณ์ อ.ชัยบาดาล จ.ลพบุรี', 'ลำนารายณ์'],
    ['ชัยบา\u200bดาล', 'ชัยบาดาล'],
    ['เมืองปาน', 'เมืองปาน'],
  ])('%s → %s', (q, name) => {
    expect(first(q)?.name).toBe(name)
  })
  test('ทุกอำเภอค้นแบบ อ. จ. เจอเป็นอันดับแรก', () => {
    const missed = file.places.flatMap(([name, , p, level]) => {
      const province = file.provinces[p]!
      return level === 'district' && province !== 'กรุงเทพมหานคร' && first(`อ.${name} จ.${province}`)?.name !== name ? [`${name} ${province}`] : []
    })
    expect(missed).toEqual([])
  })
  test('ที่กลางอำเภอบอกอำเภอนั้น', () => {
    const wrong = file.places.filter(([name, , p, level, lat, lng]) => {
      const area = nearestArea(file, [lng, lat])
      return level === 'district' && (area.district !== name || area.province !== file.provinces[p])
    })
    expect(wrong).toEqual([])
  })
})

const detailOf = (label: string) => exactPlaces(index, label).map((p) => p.detail)

describe('พิกัดที่เติม', () => {
  test('เขตและแขวงในกรุงเทพ ตำบลบอกอำเภอ และชื่อซ้ำในจังหวัดเดียวกันไม่หาย', () => {
    expect(detailOf('บางนา')).toContain('เขต กรุงเทพมหานคร')
    expect(detailOf('สีลม')).toEqual(['แขวง เขตบางรัก กรุงเทพมหานคร'])
    expect(detailOf('ลำนารายณ์')).toEqual(['ตำบล อำเภอชัยบาดาล จังหวัดลพบุรี'])
    const seen = file.places.filter((p) => p[3] === 'subdistrict').map((p) => `${p[0]}/${p[2]}`)
    expect(seen.length - new Set(seen).size).toBeGreaterThan(100)
  })
  test('จุดที่เคยอยู่กลางทะเลใช้พิกัดทางการ', () => {
    expect(exactPlaces(index, 'อ่าวนาง')[0]?.at[1]).toBeCloseTo(8.05, 1)
  })
})

describe('สถานที่จาก OpenStreetMap', () => {
  const at = { lat: 16.79, lon: 101.05 }
  const row = (tags: Record<string, string>, where = at) => ({ ...where, tags })
  test('แปลงประเภทและพื้นที่ ใช้ชื่อไทยก่อน', () => {
    const [place] = convertPlaces([row({ name: 'Wat X', 'name:th': ' วัด  ทดสอบ ', 'name:en': 'Wat X', amenity: 'place_of_worship', religion: 'buddhist' })], file)
    expect(place).toEqual(['วัด ทดสอบ', 'Wat X', 'วัด', 'เขาค้อ', 'เพชรบูรณ์', 16.79, 101.05])
  })
  test('ตัดจุดที่ไม่มีชื่ออ่านได้ เลิกใช้ ไม่รู้ประเภท หรือชื่อซ้ำใกล้กัน', () => {
    const mall = { name: 'ห้างทดสอบ', shop: 'mall' }
    const far = { lat: 13.75, lon: 100.5 }
    const rows = [row(mall), row(mall, { lat: 16.795, lon: 101.05 }), row(mall, far), row({ name: '...', shop: 'mall' }), row({ ...mall, name: 'ปิดแล้ว', disused: 'yes' }), row({ name: 'ร้าน', shop: 'tea' }), { tags: { name: 'ไม่มีพิกัด', shop: 'mall' } }]
    expect(convertPlaces(rows, file).map((r) => [r[0], r[4]])).toEqual([['ห้างทดสอบ', 'กรุงเทพมหานคร'], ['ห้างทดสอบ', 'เพชรบูรณ์']])
  })
  test('แขวงใส่เฉพาะที่ยังไม่มี และไม่เดาเขต', () => {
    const rows = ['แขวงสีลม', 'แขวงบางนาใต้'].map((name) => row({ name, admin_level: '8', boundary: 'administrative' }, { lat: 13.68, lon: 100.62 }))
    expect(convertPlaces(rows, file)).toEqual([['บางนาใต้', '', 'แขวง', '', 'กรุงเทพมหานคร', 13.68, 100.62]])
  })
  test('อำเภอจากตำบลที่ใกล้ที่สุด', () => {
    expect(nearestArea(file, [101.13, 15.21])).toEqual({ district: 'ชัยบาดาล', province: 'ลพบุรี' })
  })

  const all = [...index, ...buildLandmarkIndex(osmPlacesFileSchema.parse(read('../data/osm-places.json')))]
  test('ค้นจากบางส่วนของชื่อได้ และชื่อเขตการปกครองขึ้นก่อนสถานที่', () => {
    expect(searchPlaces(all, 'ผาซ่อนแก้ว')[0]?.detail).toBe('วัด แถวเขาค้อ จังหวัดเพชรบูรณ์')
    expect(searchPlaces(all, 'ดอนเมือง')[0]?.detail).toBe('เขต กรุงเทพมหานคร')
    expect(searchPlaces(all, 'สุวรรณภูมิ').some((p) => p.detail.startsWith('สนามบิน'))).toBe(true)
  })
  test.each([
    ['พัทยา', 'จังหวัดชลบุรี'],
    ['เขาใหญ่', 'อุทยานแห่งชาติ'],
    ['กรุงเทพ', 'ตัวเมืองกรุงเทพ'],
    ['สมุย', 'อำเภอ จังหวัดสุราษฎร์ธานี'],
    ['สนามบินเชียงใหม่', 'สนามบิน แถวเมืองเชียงใหม่'],
    ['สนามบินสุวรรณภูมิ', 'สนามบิน แถวบางพลี'],
    ['ท่าอากาศยานภูเก็ต', 'สนามบิน แถวถลาง'],
  ])('%s ขึ้นที่ที่คนรู้จักก่อน', (q, detail) => {
    expect(searchPlaces(all, q)[0]?.detail).toContain(detail)
  })
})
