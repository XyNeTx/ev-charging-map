import { z } from 'zod'
import { distanceKm } from '../../../shared/geo/distance.ts'
import type { CarSettings } from './car-settings.ts'
import { placeSchema, type Place } from '../../places/domain/schema.ts'

export const MIN_START_PERCENT = 5

export const startPercentSchema = z.int().min(MIN_START_PERCENT).max(100)

/** ค่าที่กรอกในหน้าจะไปไหน เก็บใน sessionStorage เพราะต้นทางอาจเป็นบ้าน */
export const tripFormSchema = z.strictObject({
  from: placeSchema.nullable(),
  to: placeSchema.nullable(),
  round: z.boolean(),
  startPercent: startPercentSchema,
  /** ลำดับเส้นทางที่เลือก เรียงจากสั้นไปยาว */
  routeIndex: z.int().min(0).max(1),
})

export type TripForm = Omit<z.infer<typeof tripFormSchema>, 'from' | 'to'> & { from: Place | null; to: Place | null }
export const emptyTripForm: TripForm = { from: null, to: null, round: false, startPercent: 80, routeIndex: 0 }

export type TripFormAction =
  | { type: 'place'; end: 'from' | 'to'; place: Place }
  | { type: 'swap' }
  | { type: 'round'; round: boolean }
  | { type: 'startPercent'; startPercent: number }
  | { type: 'route'; routeIndex: number }
  | { type: 'open'; form: TripForm }
  /** ระหว่างทาง back = กำลังกลับต้นทางเดิม เหลือขาเดียวเสมอเพราะต้นทางเปลี่ยนไปแล้ว */
  | { type: 'replan'; here: Place; startPercent: number; back: boolean }

export function tripFormReducer(form: TripForm, action: TripFormAction): TripForm {
  if (action.type === 'place') return { ...form, [action.end]: action.place, routeIndex: 0 }
  if (action.type === 'open') return action.form
  if (action.type === 'swap') return { ...form, from: form.to, to: form.from, routeIndex: 0 }
  if (action.type === 'round') return { ...form, round: action.round }
  if (action.type === 'replan') return { from: action.here, to: action.back ? form.from : form.to, round: false, startPercent: action.startPercent, routeIndex: 0 }
  if (action.type === 'startPercent') return { ...form, startPercent: action.startPercent }
  return { ...form, routeIndex: action.routeIndex }
}

export const isGps = (place: Place | null) => place?.accuracyM !== undefined

/** ฟอร์มที่จำไว้เอง ตำแหน่งจาก GPS ต้องกดหาใหม่ทุกครั้ง เว้นแต่ผู้ใช้กดเก็บแผน (saved-plan.ts) */
export const storableForm = (form: TripForm): TripForm => ({ ...form, from: isGps(form.from) ? null : form.from, to: isGps(form.to) ? null : form.to })

const SAME_PLACE_KM = 0.05

export const isSamePlace = (from: Place, to: Place) => distanceKm(from.at, to.at) < SAME_PLACE_KM

/** จุดแวะที่ผู้ใช้แก้ไว้ใช้ได้กับค่าชุดนี้เท่านั้น */
export const signatureOf = ({ from, to, round, routeIndex, startPercent }: TripForm, car: CarSettings | null) => JSON.stringify([from?.at, to?.at, round, routeIndex, startPercent, car])
