import { canChoose } from '../../stations/domain/usable.ts'
import { drivenKm } from './battery.ts'
import type { Trip } from './trip.ts'

const LONG_GAP_KM = 80

export type Gap = { fromKm: number; toKm: number; driveKm: number }

/** ช่วงระหว่างจุดที่รถใช้ได้ นับข้ามขา รวมต้นกับปลาย และนับจุดที่ยังไม่ได้ตรวจด้วย */
function gapsOf(trip: Trip): Gap[] {
  const marks = [0, ...trip.points.filter((p) => canChoose(p.station, trip.dcConnector)).map((p) => p.km), trip.totalKm]
  return marks.slice(1).map((toKm, i) => {
    const fromKm = marks[i] ?? 0
    return { fromKm, toKm, driveKm: drivenKm(fromKm, toKm, trip.ferries) }
  })
}

/** ช่วงเกิน 80 กม. ที่ไม่พบจุดที่รถใช้ได้ */
export const longGaps = (trip: Trip): Gap[] => gapsOf(trip).filter((g) => g.driveKm > LONG_GAP_KM)

export const widestGap = (trip: Trip): number => Math.max(...gapsOf(trip).map((g) => g.driveKm))
