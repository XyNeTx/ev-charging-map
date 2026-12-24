import type { RouteOption } from '../../routing/domain/route.ts'

export type Ferries = RouteOption['ferries']
export type BatteryStatus = 'ok' | 'low' | 'unreachable'

/** ค่าตั้งต้นของแบตสำรอง ผู้ใช้แก้ได้ */
export const DEFAULT_RESERVE_PERCENT = 15

/** ถนนจริงยาวกว่าเส้นตรงราวนี้ */
const DETOUR = 1.3

/** ระยะขับเข้าหรือออกจากจุดชาร์จขาเดียว (ค่าประมาณ) */
export const detourKm = (km: number) => km * DETOUR

/** กลับกันของ detourKm: ขับได้ km จะไปได้ไกลแบบเส้นตรงเท่าไร */
export const straightKm = (km: number) => km / DETOUR

export type Drive = {
  /** % ตอนออก */
  start: number
  /** กม. ที่ขับตามเส้นทาง ไม่รวมช่วงเรือ */
  km: number
  /** ระยะเส้นตรงจากจุดที่ออกถึงเส้นทาง */
  startDetourStraightKm?: number
  /** ระยะเส้นตรงจากเส้นทางถึงจุดหมาย */
  detourStraightKm?: number
}

/** % เมื่อถึงแบบทางราบ ไม่ปัดเศษ และติดลบได้ */
export function arrivePercent({ start, km, startDetourStraightKm = 0, detourStraightKm = 0 }: Drive, kmPerPercent: number): number {
  return start - (km + detourKm(startDetourStraightKm) + detourKm(detourStraightKm)) / kmPerPercent
}

export type Stretch = { km: number; climbM: number; descentM: number }
export type Rates = {
  kmPerPercent: number
  /** % ที่ใช้เพิ่มต่อการไต่ 100 ม. */
  climbPercentPer100m: number
  /** % ที่ได้คืนต่อการลง 100 ม. */
  descentPercentPer100m: number
}

/** % เมื่อขับผ่านแต่ละช่วงตามลำดับ และ % ต่ำสุดระหว่างทาง แบตเต็มแล้วหรือหมดแล้วลงเขาไม่ได้ไฟคืน */
export function driveStretches(start: number, stretches: readonly Stretch[], rates: Rates): { percent: number; lowest: number } {
  let percent = start
  let lowest = start
  for (const { km, climbM, descentM } of stretches) {
    const back = percent > 0 ? (descentM / 100) * rates.descentPercentPer100m : 0
    percent = Math.min(100, percent - km / rates.kmPerPercent - (climbM / 100) * rates.climbPercentPer100m + back)
    lowest = Math.min(lowest, percent)
  }
  return { percent, lowest }
}

export function batteryStatus(percent: number, reservePercent: number): BatteryStatus {
  if (percent <= 0) return 'unreachable'
  return percent < reservePercent ? 'low' : 'ok'
}

/** ปัดลงเสมอ เพื่อไม่ให้ขัดกับคำเตือนแบตต่ำ */
export const shownPercent = (percent: number) => Math.max(0, Math.floor(percent))

/** กม. ที่ขับจริงระหว่างสองจุดบนเส้นทาง ตัดช่วงเรือออก */
export function drivenKm(fromKm: number, toKm: number, ferries: Ferries): number {
  return ferries.reduce((km, f) => km - Math.max(0, Math.min(toKm, f.toKm) - Math.max(fromKm, f.fromKm)), toKm - fromKm)
}

/** กม. บนเส้นทางหลังขับไปอีก km กม. ข้ามช่วงเรือโดยไม่คิดแบต ferries ต้องเรียงตาม กม. */
export function kmAfterDriving(fromKm: number, km: number, ferries: Ferries): number {
  let at = fromKm + km
  for (const f of ferries) if (f.toKm > fromKm && f.fromKm < at) at += f.toKm - Math.max(fromKm, f.fromKm)
  return at
}
