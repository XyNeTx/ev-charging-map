import { z } from 'zod'
import { DEFAULT_RESERVE_PERCENT } from '../domain/battery.ts'
import { vehicleSchema, type Vehicle } from '../domain/vehicle.ts'

const slope = vehicleSchema.shape.climbPercentPer100m.nullable().default(null)

/** ค่ารถของผู้ใช้ เก็บใน localStorage */
export const carSettingsSchema = z
  .strictObject({
    ...vehicleSchema.shape,
    /** null = ไม่ทราบ คิดแบบทางราบ ค่าที่เก็บไว้ก่อนมีช่องนี้ก็เป็น null */
    climbPercentPer100m: slope,
    descentPercentPer100m: slope,
    /** null = รถที่กรอกเอง */
    id: vehicleSchema.shape.id.nullable(),
    dcConnector: vehicleSchema.shape.dcConnector.unwrap(),
    reservePercent: z.number().min(5).max(50),
  })
  // ลงเขาได้คืนมากกว่าที่ใช้ขึ้นไม่ได้ ไม่งั้นแบตจะเพิ่มเองบนทางขึ้นลง
  .refine((c) => c.climbPercentPer100m === null || (c.descentPercentPer100m ?? 0) <= c.climbPercentPer100m, { path: ['descentPercentPer100m'] })

export type CarSettings = z.infer<typeof carSettingsSchema>

/** รถใน vehicles.json ที่ยังไม่มีค่าขึ้นเขาในเครื่อง ใช้ค่าของรุ่นนั้น */
export function withModelSlope(car: CarSettings, vehicles: readonly Vehicle[]): CarSettings {
  const model = vehicles.find((v) => v.id === car.id)
  if (!model || car.climbPercentPer100m !== null) return car
  return { ...car, climbPercentPer100m: model.climbPercentPer100m, descentPercentPer100m: car.descentPercentPer100m ?? model.descentPercentPer100m }
}

/** ช่องในฟอร์ม ถามเป็นระยะเมื่อชาร์จเต็ม เพราะคนรู้เลขนี้มากกว่าระยะต่อ 1% */
export const CAR_FIELDS = ['name', 'dcConnector', 'fullRangeKm', 'reservePercent', 'acConnector', 'batteryKwh', 'maxDcKw', 'maxAcKw', 'climbPercentPer100m', 'descentPercentPer100m'] as const
export type CarField = (typeof CAR_FIELDS)[number]
export type CarInput = Record<CarField, string>
export type CarErrors = Partial<Record<CarField, string>>

const show = (value: string | number | null | undefined) => (value === null || value === undefined ? '' : String(value))

/** ค่าเริ่มต้นของฟอร์ม จากค่าที่บันทึกไว้ หรือรถใน vehicles.json หรือว่างสำหรับรถคันอื่น */
export function toCarInput(car: Partial<CarSettings | Vehicle>): CarInput {
  return {
    name: show(car.name),
    dcConnector: show(car.dcConnector),
    fullRangeKm: show(car.kmPerPercent === undefined ? null : Number((car.kmPerPercent * 100).toFixed(1))),
    reservePercent: show('reservePercent' in car ? car.reservePercent : DEFAULT_RESERVE_PERCENT),
    acConnector: show(car.acConnector),
    batteryKwh: show(car.batteryKwh),
    maxDcKw: show(car.maxDcKw),
    maxAcKw: show(car.maxAcKw),
    climbPercentPer100m: show(car.climbPercentPer100m),
    descentPercentPer100m: show(car.descentPercentPer100m),
  }
}

const ERRORS: Record<CarField, string> = {
  name: 'ใส่ชื่อรถ',
  dcConnector: 'เลือกหัวชาร์จ DC',
  fullRangeKm: 'ใส่ตัวเลข 50 ถึง 1500',
  reservePercent: 'ใส่ตัวเลข 5 ถึง 50',
  acConnector: 'เลือกหัวชาร์จ AC',
  batteryKwh: 'ใส่ตัวเลข 5 ถึง 250 หรือเว้นว่าง',
  maxDcKw: 'ใส่ตัวเลข 1 ถึง 500 หรือเว้นว่าง',
  maxAcKw: 'ใส่ตัวเลข 1 ถึง 500 หรือเว้นว่าง',
  climbPercentPer100m: 'ใส่ตัวเลข 0 ถึง 5 หรือเว้นว่าง',
  descentPercentPer100m: 'ใส่ตัวเลข 0 ถึง 5 ไม่เกินค่าขึ้นเขา หรือเว้นว่าง',
}

const word = (value: string) => value.trim() || null
const number = (value: string) => (value.trim() === '' ? null : Number(value))

/** ช่องว่าง = ไม่ทราบ (null) */
export function parseCarInput(id: string | null, input: CarInput): { ok: true; car: CarSettings } | { ok: false; errors: CarErrors } {
  const fullRangeKm = number(input.fullRangeKm)
  const parsed = carSettingsSchema.safeParse({
    id,
    name: word(input.name),
    dcConnector: word(input.dcConnector),
    acConnector: word(input.acConnector),
    kmPerPercent: fullRangeKm === null ? null : fullRangeKm / 100,
    reservePercent: number(input.reservePercent),
    batteryKwh: number(input.batteryKwh),
    maxDcKw: number(input.maxDcKw),
    maxAcKw: number(input.maxAcKw),
    climbPercentPer100m: number(input.climbPercentPer100m),
    descentPercentPer100m: number(input.descentPercentPer100m),
  })
  if (parsed.success) return { ok: true, car: parsed.data }
  const wrong = new Set(parsed.error.issues.map((i) => (i.path[0] === 'kmPerPercent' ? 'fullRangeKm' : i.path[0])))
  return { ok: false, errors: Object.fromEntries(CAR_FIELDS.filter((f) => wrong.has(f)).map((f) => [f, ERRORS[f]])) }
}
