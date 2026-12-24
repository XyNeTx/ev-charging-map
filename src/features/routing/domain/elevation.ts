import { distanceKm, type LngLat } from '../../../shared/geo/distance.ts'
import type { RouteOption } from './route.ts'

/** ความสูงเป็นเมตรของแต่ละพิกัด เรียงตามที่ส่งไป */
export type FindElevations = (points: readonly LngLat[]) => Promise<number[]>

/** Open-Meteo นับโควตาตามพิกัด 600 ต่อนาที ไป-กลับไกลๆ จึงต้องไม่กินหมดในทริปเดียว วัดแล้ว 572 กม. ต่างจาก 300 จุดราว 1% ของแบต */
const MAX_POINTS = 150

/** พิกัดห่างเท่ากันตลอดเส้นทาง อย่างน้อย 1 กม. ไม่เกิน maxPoints จุด รวมต้นและปลาย */
export function sampleRoute({ geometry, distanceKm: totalKm }: RouteOption, maxPoints = MAX_POINTS): { km: number; at: LngLat }[] {
  const [first] = geometry
  if (!first || totalKm <= 0) return []
  const gaps = Math.min(maxPoints - 1, Math.max(1, Math.floor(totalKm)))
  const samples = [{ km: 0, at: first }]
  let before = first
  let beforeKm = 0
  for (const point of geometry) {
    const km = beforeKm + distanceKm(before, point)
    for (let next = (samples.length * totalKm) / gaps; samples.length < gaps && next <= km; next = (samples.length * totalKm) / gaps) {
      const share = (next - beforeKm) / (km - beforeKm)
      samples.push({ km: next, at: [before[0] + (point[0] - before[0]) * share, before[1] + (point[1] - before[1]) * share] })
    }
    before = point
    beforeKm = km
  }
  return [...samples, { km: totalKm, at: before }]
}
