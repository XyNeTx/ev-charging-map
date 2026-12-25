import { z } from 'zod'
import { isOpen } from '../../stations/domain/usable.ts'
import type { OnRoute } from '../domain/along.ts'
import { autoPlan, CHARGE_TO, type Plan } from '../domain/auto-plan.ts'
import { evaluate, type Stop, type Trip } from '../domain/trip.ts'

/** จุดแวะแบบย่อสำหรับเก็บใน storage */
export const stopRefSchema = z.strictObject({ key: z.string(), leg: z.int().min(0).max(1), chargeTo: z.number().min(0).max(100) })
export const stopRefsSchema = z.array(stopRefSchema).max(50)
export type StopRef = z.infer<typeof stopRefSchema>

export const toRefs = (stops: readonly Stop[]): StopRef[] => stops.map(({ point, chargeTo }) => ({ key: point.station.key, leg: point.leg, chargeTo }))

/** undefined = ปิดไปแล้ว หรือไม่อยู่บนเส้นทางนี้ */
export const findPoint = (trip: Trip, { key, leg }: Pick<StopRef, 'key' | 'leg'>) => trip.points.find((p) => p.station.key === key && p.leg === leg && isOpen(p.station))

/** null = มีจุดที่ปิดหรือไม่อยู่บนเส้นทางนี้แล้ว */
export function fromRefs(trip: Trip, refs: readonly StopRef[]): Stop[] | null {
  const stops = refs.flatMap((ref) => {
    const point = findPoint(trip, ref)
    return point ? [{ point, chargeTo: ref.chargeTo }] : []
  })
  return stops.length === refs.length ? stops : null
}

/** เปลี่ยนจุดที่ index หรือเพิ่มจุดใหม่ (null) จุดก่อนหน้าไม่เปลี่ยน จุดหลังจากนั้นจัดใหม่ */
export function placeStop(trip: Trip, stops: readonly Stop[], index: number | null, point: OnRoute): Stop[] {
  const before = stops.filter((s, i) => (index === null || i < index) && s.point.km < point.km)
  return autoPlan(trip, [...before, { point, chargeTo: CHARGE_TO }]).stops
}

export const removeStop = (stops: readonly Stop[], index: number): Stop[] => stops.filter((_, i) => i !== index)

export const setChargeTo = (stops: readonly Stop[], index: number, chargeTo: number): Stop[] => stops.map((s, i) => (i === index ? { ...s, chargeTo } : s))

/** เก็บจุดต้นแผนที่ยังไปถึงได้ แล้วจัดที่เหลือใหม่ helps = ได้แผนที่ไปต่อได้จริง */
export function replanRest(trip: Trip, stops: readonly Stop[]): Plan & { helps: boolean } {
  const firstBad = evaluate(trip, stops).stops.findIndex((s) => s.status !== 'ok')
  const keep = firstBad === -1 ? stops : stops.slice(0, firstBad)
  const plan = autoPlan(trip, keep)
  return { ...plan, helps: plan.complete || plan.stops.length > keep.length }
}

export type PlanEdit = { stops: StopRef[]; undo: { stops: StopRef[]; message: string; tag: string } | null }

/** tag เดียวกันติดกัน เช่น ลาก "ชาร์จถึง" ของจุดเดิม นับเป็นการเปลี่ยนครั้งเดียว */
export function recordEdit(edit: PlanEdit, stops: readonly Stop[], message: string, tag: string): PlanEdit {
  return { stops: toRefs(stops), undo: { stops: edit.undo?.tag === tag ? edit.undo.stops : edit.stops, message, tag } }
}

export const undoEdit = (edit: PlanEdit): PlanEdit => ({ stops: edit.undo?.stops ?? edit.stops, undo: null })
