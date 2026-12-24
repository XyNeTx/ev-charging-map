import { afterEach, describe, expect, test, vi } from 'vitest'
import { emptyTripForm, isGps, storableForm, tripFormSchema } from '../src/features/planning/application/trip-form.ts'
import type { Place } from '../src/features/places/domain/schema.ts'
import { createLocator, locationGranted } from '../src/shared/browser/locate.ts'

const now = Date.now()
const position = (accuracy: number, ageMs = 0): GeolocationPosition => {
  const coords = { longitude: 100.5, latitude: 14.5, accuracy, altitude: null, altitudeAccuracy: null, heading: null, speed: null }
  return { coords: { ...coords, toJSON: () => coords }, timestamp: now - ageMs, toJSON: () => coords }
}
const found = (p: GeolocationPosition) => createLocator(() => ({ getCurrentPosition: (ok) => ok(p) }))()
const refused = (code: number) => createLocator(() => ({ getCurrentPosition: (_, fail) => fail?.({ code, message: '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) }))()

describe('ตำแหน่งของฉัน', () => {
  test('ได้พิกัดแบบ lng,lat พร้อมความแม่นยำ', async () => {
    expect(await found(position(500))).toEqual({ status: 'ok', located: { at: [100.5, 14.5], accuracyM: 500 } })
  })
  test('คลาดเกิน 500 ม. หรือเก่ากว่า 1 นาที ไม่นำไปใช้', async () => {
    expect(await found(position(501))).toEqual({ status: 'failed', problem: { kind: 'inaccurate', accuracyM: 501 } })
    expect(await found(position(10, 70_000))).toEqual({ status: 'failed', problem: { kind: 'old' } })
    expect(await found(position(10, 50_000))).toMatchObject({ status: 'ok' })
  })
  test.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
  ])('รหัส %i → %s', async (code, kind) => {
    expect(await refused(code)).toEqual({ status: 'failed', problem: { kind } })
  })
  test('ขอตำแหน่งใหม่ทุกครั้ง ไม่ใช้ค่าที่ browser จำไว้', async () => {
    const getCurrentPosition = vi.fn<Geolocation['getCurrentPosition']>((ok) => ok(position(10)))
    await createLocator(() => ({ getCurrentPosition }))()
    expect(getCurrentPosition.mock.calls[0]?.[2]).toMatchObject({ maximumAge: 0 })
  })
})

describe('ตำแหน่งจาก GPS ไม่ถูกเก็บลงเครื่อง', () => {
  const typed: Place = { name: 'ก', detail: '', at: [100, 14] }
  const gps: Place = { name: 'ตำแหน่งของฉัน', detail: '', at: [100.5, 14.5], accuracyM: 12 }
  test('ตัดออกไม่ว่าอยู่ช่องไหน แต่เก็บที่ที่ผู้ใช้เลือกเอง', () => {
    expect([typed, gps, null].map(isGps)).toEqual([false, true, false])
    expect(storableForm({ ...emptyTripForm, from: gps, to: typed })).toEqual({ ...emptyTripForm, to: typed })
    expect(storableForm({ ...emptyTripForm, from: typed, to: gps })).toEqual({ ...emptyTripForm, from: typed })
  })
  test('ถ้าหลุดไปเก็บ อ่านกลับมาใช้ไม่ได้', () => {
    expect(tripFormSchema.safeParse({ ...emptyTripForm, from: gps }).success).toBe(false)
  })
})

const permission = (state: string) => vi.stubGlobal('window', { navigator: { permissions: { query: async () => ({ state }) } } })

describe('หาตำแหน่งให้เองตอนเปิดเว็บ', () => {
  afterEach(() => void vi.unstubAllGlobals())
  test('เฉพาะเมื่อเคยอนุญาตไว้แล้ว', async () => {
    permission('granted')
    expect(await locationGranted()).toBe(true)
    permission('prompt')
    expect(await locationGranted()).toBe(false)
  })
  test('browser บอกไม่ได้ ถือว่ายังไม่อนุญาต', async () => {
    vi.stubGlobal('window', { navigator: {} })
    expect(await locationGranted()).toBe(false)
  })
})
