import type { RouteOption } from '../../routing/infrastructure/osrm.ts'

export type Ferries = RouteOption['ferries']
export type BatteryStatus = 'ok' | 'low' | 'unreachable'

/** ค่าตั้งต้นของแบตสำรอง ผู้ใช้แก้ได้ */
export const DEFAULT_RESERVE_PERCENT = 15

/** ระยะขับเข้าหรือออกจากจุดชาร์จขาเดียว (ค่าประมาณ) */
export const detourKm = (straightKm: number) => straightKm * 1.3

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
