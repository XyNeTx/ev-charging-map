export type LngLat = readonly [lng: number, lat: number]

const RAD = Math.PI / 180
const EARTH_KM = 6371.0088

/** ระยะเส้นตรงบนผิวโลก (กม.) */
export function distanceKm(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * RAD
  const dLng = (b[0] - a[0]) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h))
}

const CIRCLE_POINTS = 72

/** วงกลมรอบจุด เป็นรูปปิด เริ่มที่ทิศใต้ */
export function circleAround([lng, lat]: LngLat, km: number): LngLat[] {
  const angle = km / EARTH_KM
  const y = lat * RAD
  return Array.from({ length: CIRCLE_POINTS + 1 }, (_, i) => {
    const turn = Math.PI + ((i % CIRCLE_POINTS) * 2 * Math.PI) / CIRCLE_POINTS
    const y2 = Math.asin(Math.sin(y) * Math.cos(angle) + Math.cos(y) * Math.sin(angle) * Math.cos(turn))
    const x2 = lng * RAD + Math.atan2(Math.sin(turn) * Math.sin(angle) * Math.cos(y), Math.cos(angle) - Math.sin(y) * Math.sin(y2))
    return [x2 / RAD, y2 / RAD] as const
  })
}

/** จุดอยู่ในรูปปิดใดรูปหนึ่งหรือไม่ (ray casting) */
export function insideRings(point: LngLat, rings: readonly (readonly LngLat[])[]): boolean {
  const [x, y] = point
  return rings.some((ring) => {
    let inside = false
    let prev = ring.at(-1)
    for (const cur of ring) {
      if (prev && cur[1] > y !== prev[1] > y && x < ((prev[0] - cur[0]) * (y - cur[1])) / (prev[1] - cur[1]) + cur[0]) inside = !inside
      prev = cur
    }
    return inside
  })
}
