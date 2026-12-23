import { readFileSync } from 'node:fs'
import { describe, expect, test, vi } from 'vitest'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { placesFileSchema } from '../src/features/places/domain/schema.ts'
import { insideRings } from '../src/shared/geo/distance.ts'
import { geocode } from '../src/features/places/infrastructure/photon.ts'
import { buildIndex, exactPlaces, placeLabel, searchPlaces } from '../src/features/places/domain/search.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const file = placesFileSchema.parse(read('../data/places.json'))
const index = buildIndex(file)
const first = (q: string) => searchPlaces(index, q)[0]

describe('places.json', () => {
  test('มีครบ 77 จังหวัด และพิกัดอยู่ในไทยทุกแถว', () => {
    const { rings } = boundarySchema.parse(read('../data/thailand-boundary.json'))
    expect(file.places.filter((p) => p[3] === 'province')).toHaveLength(77)
    expect(file.places.filter((p) => !insideRings([p[5], p[4]], rings))).toEqual([])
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
