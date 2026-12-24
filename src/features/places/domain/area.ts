import { distanceKm, type LngLat } from '../../../shared/geo/distance.ts'
import type { PlacesFile } from './schema.ts'

const BANGKOK = 'กรุงเทพมหานคร'

/** เช่น "อำเภอชัยบาดาล จังหวัดลพบุรี" หรือ "เขตดุสิต กรุงเทพมหานคร" */
export function areaName(district: string, province: string): string {
  const inBangkok = province === BANGKOK
  return [district && `${inBangkok ? 'เขต' : 'อำเภอ'}${district}`, inBangkok ? province : `จังหวัด${province}`].filter((x) => x !== '').join(' ')
}

/** อำเภอเป็นค่าประมาณ จึงใช้คำว่า "แถว" */
export const roughArea = (district: string, province: string) => `${district && `แถว${district} `}${areaName('', province)}`

/** อำเภอและจังหวัดของตำบลหรือตัวอำเภอที่ใกล้ที่สุด เป็นค่าประมาณเมื่ออยู่ใกล้รอยต่อ */
export function nearestArea(file: PlacesFile, at: LngLat): { district: string; province: string } {
  let best = { km: Infinity, district: '', province: '' }
  for (const [name, , p, level, lat, lng, d] of file.places) {
    // ตัวเมืองของจังหวัดไม่มีชื่ออำเภอในแถวเดียวกัน ใช้ตำบลรอบๆ แทน
    if (level === 'province') continue
    // 1 องศาละติจูดยาวกว่า 111 กม. ห่างแค่แนวเหนือใต้ก็ไกลกว่าแล้ว ไม่ต้องคำนวณเต็มสูตร
    if (Math.abs(lat - at[1]) * 111 > best.km) continue
    const km = distanceKm(at, [lng, lat])
    if (km < best.km) best = { km, district: level === 'district' ? name : ((d === null ? undefined : file.districts[d]) ?? ''), province: file.provinces[p] ?? '' }
  }
  return { district: best.district, province: best.province }
}
