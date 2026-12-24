import { z } from 'zod'
import { DEFAULT_RESERVE_PERCENT } from '../domain/battery.ts'
import { vehicleSchema, type Vehicle } from '../domain/vehicle.ts'

/** ค่ารถของผู้ใช้ เก็บใน localStorage ค่าขึ้นลงเขายังไม่มีให้กรอกจนกว่าจะคิดความสูง */
export const carSettingsSchema = z.strictObject({
  ...vehicleSchema.omit({ climbPercentPer100m: true, descentPercentPer100m: true }).shape,
  /** null = รถที่กรอกเอง */
  id: vehicleSchema.shape.id.nullable(),
  dcConnector: vehicleSchema.shape.dcConnector.unwrap(),
  reservePercent: z.number().min(5).max(50),
})

export type CarSettings = z.infer<typeof carSettingsSchema>

/** ช่องในฟอร์ม ถามเป็นระยะเมื่อชาร์จเต็ม เพราะคนรู้เลขนี้มากกว่าระยะต่อ 1% */
export const CAR_FIELDS = ['name', 'dcConnector', 'fullRangeKm', 'reservePercent', 'acConnector', 'batteryKwh', 'maxDcKw', 'maxAcKw'] as const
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
  })
  if (parsed.success) return { ok: true, car: parsed.data }
  const wrong = new Set(parsed.error.issues.map((i) => (i.path[0] === 'kmPerPercent' ? 'fullRangeKm' : i.path[0])))
  return { ok: false, errors: Object.fromEntries(CAR_FIELDS.filter((f) => wrong.has(f)).map((f) => [f, ERRORS[f]])) }
}
