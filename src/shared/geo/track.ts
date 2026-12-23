import { distanceKm, type LngLat } from './distance.ts'

export type Bounds = [west: number, south: number, east: number, north: number]

/** เส้นทางหลายขาที่ต่อกัน พร้อม กม. สะสมของทุกจุด */
export type Track = { legs: { line: readonly LngLat[]; marks: readonly number[] }[]; totalKm: number }

export function createTrack(lines: readonly (readonly LngLat[])[]): Track {
  let km = 0
  const legs = lines.map((line) => ({
    line,
    marks: line.map((p, i) => {
      km += distanceKm(line[i - 1] ?? p, p)
      return km
    }),
  }))
  return { legs, totalKm: km }
}

function between(a: LngLat, b: LngLat, share: number): LngLat {
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]
}

/** ตัดเส้นทางช่วง กม. ที่ต้องการ แยกตามขา ขาที่ไม่อยู่ในช่วงไม่คืนมา */
export function sliceTrack({ legs }: Track, fromKm: number, toKm: number): LngLat[][] {
  return legs.flatMap(({ line, marks }) => {
    const part: LngLat[] = []
    for (const [i, p] of line.entries()) {
      const km = marks[i] ?? 0
      const before = line[i - 1]
      const beforeKm = marks[i - 1] ?? km
      if (before && km > beforeKm) {
        const share = (at: number) => (at - beforeKm) / (km - beforeKm)
        if (fromKm > beforeKm && fromKm < km) part.push(between(before, p, share(fromKm)))
        if (toKm > beforeKm && toKm < km) part.push(between(before, p, share(toKm)))
      }
      if (km >= fromKm && km <= toKm) part.push(p)
    }
    return part.length > 1 ? [part] : []
  })
}

/** จุดบนเส้นทางที่ กม. นั้น */
export function pointAtKm(track: Track, km: number): LngLat | null {
  const last = sliceTrack(track, 0, km).at(-1)?.at(-1)
  return last ?? track.legs[0]?.line[0] ?? null
}

export function boundsOf(points: readonly LngLat[]): Bounds | null {
  if (points.length === 0) return null
  const lngs = points.map((p) => p[0])
  const lats = points.map((p) => p[1])
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)]
}
