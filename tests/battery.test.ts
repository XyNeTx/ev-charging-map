import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import { arrivePercent, batteryStatus, drivenKm, kmAfterDriving, shownPercent } from '../src/features/planning/domain/battery.ts'

const flatCase = z.strictObject({
  name: z.string(),
  start: z.number(),
  startDetourStraightKm: z.number().default(0),
  km: z.number(),
  detourStraightKm: z.number(),
  arrive: z.number(),
  status: z.enum(['ok', 'low', 'unreachable']),
})
const { settings, flat } = z
  .object({ settings: z.object({ kmPerPercent: z.number(), reservePercent: z.number() }), flat: z.array(flatCase).min(1) })
  .parse(JSON.parse(readFileSync(new URL('./expected-battery.json', import.meta.url), 'utf8')))

test.each(flat)('expected-battery: $name', ({ arrive, status, ...drive }) => {
  const percent = arrivePercent(drive, settings.kmPerPercent)
  expect(percent).toBeCloseTo(arrive, 9)
  expect(batteryStatus(percent, settings.reservePercent)).toBe(status)
})

test.each([
  [14.7, 14],
  [15, 15],
  [0.9, 0],
  [-10, 0],
])('แสดง %f เป็น %i%%', (percent, shown) => {
  expect(shownPercent(percent)).toBe(shown)
})

describe('ช่วงเรือไม่คิดแบต', () => {
  const ferries = [{ fromKm: 50, toKm: 80 }]
  test.each([
    [0, 100, 70],
    [60, 100, 20],
    [0, 60, 50],
    [80, 100, 20],
  ])('กม. %i ถึง %i ขับจริง %i กม.', (from, to, km) => {
    expect(drivenKm(from, to, ferries)).toBe(km)
  })
  test.each([
    [0, 40, 40],
    [0, 60, 90],
    [60, 10, 90],
    [90, 10, 100],
  ])('จาก กม. %i ขับ %i กม. ถึง กม. %i', (from, km, at) => {
    expect(kmAfterDriving(from, km, ferries)).toBe(at)
  })
})
