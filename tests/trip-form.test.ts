import { describe, expect, test } from 'vitest'
import { carSettingsSchema, parseCarInput, toCarInput, withModelSlope } from '../src/features/planning/application/car-settings.ts'
import { emptyTripForm, isSamePlace, tripFormReducer, tripFormSchema } from '../src/features/planning/application/trip-form.ts'
import { vehicleSchema } from '../src/features/planning/domain/vehicle.ts'
import type { Place } from '../src/features/places/domain/schema.ts'
import { readStored, writeStored } from '../src/shared/browser/storage.ts'

const A: Place = { name: 'ก', detail: 'ตำบล จังหวัดก', at: [100, 14] }
const B: Place = { name: 'ข', detail: 'ตำบล จังหวัดข', at: [101, 15] }

const fake = (text: string | null) => () => ({ getItem: () => text })
const blocked = (): Storage => {
  throw new DOMException('denied', 'SecurityError')
}

describe('ฟอร์มจะไปไหน', () => {
  const chosen = { ...emptyTripForm, from: A, to: B, routeIndex: 1 }
  test('เปลี่ยนสถานที่หรือสลับ ล้างเส้นทางที่เลือก', () => {
    expect(tripFormReducer(chosen, { type: 'place', end: 'to', place: A })).toMatchObject({ from: A, to: A, routeIndex: 0 })
    expect(tripFormReducer(chosen, { type: 'swap' })).toMatchObject({ from: B, to: A, routeIndex: 0 })
  })
  test('ปรับแบตหรือไป-กลับ ไม่ล้างค่าอื่น', () => {
    expect(tripFormReducer(chosen, { type: 'startPercent', startPercent: 60 })).toEqual({ ...chosen, startPercent: 60 })
    expect(tripFormReducer(chosen, { type: 'round', round: true })).toEqual({ ...chosen, round: true })
    expect(tripFormReducer(emptyTripForm, { type: 'route', routeIndex: 1 }).routeIndex).toBe(1)
  })
  test('วางแผนใหม่ระหว่างทาง: คงปลายทางเดิม หรือกลับต้นทางเดิม เหลือขาเดียว', () => {
    const here: Place = { name: 'ตำแหน่งของฉัน', detail: '', at: [100.5, 14.5], accuracyM: 10 }
    const round = { ...chosen, round: true }
    expect(tripFormReducer(round, { type: 'replan', here, startPercent: 42, back: false })).toEqual({ from: here, to: B, round: false, startPercent: 42, routeIndex: 0 })
    expect(tripFormReducer(round, { type: 'replan', here, startPercent: 42, back: true })).toMatchObject({ from: here, to: A, round: false })
  })
  test('ที่เดียวกันดูจากพิกัด', () => {
    expect(isSamePlace(A, { ...B, at: A.at })).toBe(true)
    expect(isSamePlace(A, B)).toBe(false)
  })
})

describe('ค่ารถ', () => {
  const full = { name: 'รถทดสอบ', dcConnector: 'CHAdeMO', fullRangeKm: '350', reservePercent: '20', acConnector: '', batteryKwh: '', maxDcKw: '', maxAcKw: '', climbPercentPer100m: '1.2', descentPercentPer100m: '' }
  test('ช่องว่างเป็นไม่ทราบ และแปลงกลับไปแก้ได้เหมือนเดิม', () => {
    const result = parseCarInput(null, full)
    expect(result).toEqual({ ok: true, car: { id: null, name: 'รถทดสอบ', dcConnector: 'CHAdeMO', acConnector: null, kmPerPercent: 3.5, reservePercent: 20, batteryKwh: null, maxDcKw: null, maxAcKw: null, climbPercentPer100m: 1.2, descentPercentPer100m: null } })
    expect(result.ok && toCarInput(result.car)).toEqual(full)
  })
  test('บอกช่องที่ผิด', () => {
    const result = parseCarInput(null, { ...full, name: ' ', dcConnector: '', fullRangeKm: '49', batteryKwh: '3', maxDcKw: '501', maxAcKw: 'abc', climbPercentPer100m: '6' })
    expect(!result.ok && Object.keys(result.errors)).toEqual(['name', 'dcConnector', 'fullRangeKm', 'batteryKwh', 'maxDcKw', 'maxAcKw', 'climbPercentPer100m'])
  })
  test('ลงเขาได้แบตคืนมากกว่าที่ใช้ขึ้นไม่ได้', () => {
    const result = parseCarInput(null, { ...full, climbPercentPer100m: '1', descentPercentPer100m: '1.5' })
    expect(!result.ok && Object.keys(result.errors)).toEqual(['descentPercentPer100m'])
    expect(parseCarInput(null, { ...full, climbPercentPer100m: '1', descentPercentPer100m: '1' }).ok).toBe(true)
  })
  test('ค่าที่เก็บไว้ก่อนมีช่องขึ้นเขายังใช้ได้ และรถที่รู้จักได้ค่าของรุ่นนั้น', () => {
    const old = { id: 'test-ev', name: 'รถทดสอบ', dcConnector: 'CCS2', acConnector: null, kmPerPercent: 4, reservePercent: 20, batteryKwh: null, maxDcKw: null, maxAcKw: null }
    const car = readStored(fake(JSON.stringify(old)), 'k', carSettingsSchema)
    expect(car).toEqual({ ...old, climbPercentPer100m: null, descentPercentPer100m: null })
    const model = vehicleSchema.parse({ id: 'test-ev', name: 'รถทดสอบ', dcConnector: 'CCS2', acConnector: null, batteryKwh: null, maxDcKw: null, maxAcKw: null, kmPerPercent: 4, climbPercentPer100m: 1.5, descentPercentPer100m: 0.5 })
    expect(withModelSlope(car!, [model])).toMatchObject({ climbPercentPer100m: 1.5, descentPercentPer100m: 0.5, reservePercent: 20 })
    expect(withModelSlope({ ...car!, climbPercentPer100m: 2 }, [model])).toMatchObject({ climbPercentPer100m: 2 })
    expect(withModelSlope({ ...car!, id: null }, [model])).toMatchObject({ climbPercentPer100m: null })
  })
  test('รถใหม่ได้แบตสำรองตั้งต้น 15', () => {
    expect(toCarInput({}).reservePercent).toBe('15')
  })
})

describe('ค่าที่เก็บในเครื่อง', () => {
  test.each([
    ['ไม่มีค่า', null],
    ['ไม่ใช่ JSON', '{'],
    ['โครงสร้างผิด', '{"from":1}'],
    ['แบตเกินช่วง', JSON.stringify({ ...emptyTripForm, startPercent: 120 })],
  ])('%s → ตั้งค่าใหม่', (_, text) => {
    expect(readStored(fake(text), 'k', tripFormSchema)).toBeNull()
  })
  test('ค่าถูกต้องอ่านกลับได้', () => {
    const form = { ...emptyTripForm, from: A }
    expect(readStored(fake(JSON.stringify(form)), 'k', tripFormSchema)).toEqual(form)
    expect(readStored(fake('{}'), 'k', carSettingsSchema)).toBeNull()
  })
  test('browser ปิด storage ไว้ ไม่พัง', () => {
    expect(readStored(blocked, 'k', tripFormSchema)).toBeNull()
    expect(() => writeStored(blocked, 'k', 1)).not.toThrow()
  })
})
