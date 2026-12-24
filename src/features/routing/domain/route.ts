import type { LngLat } from '../../../shared/geo/distance.ts'

export type RouteOption = {
  geometry: LngLat[]
  /** ระยะตาม geometry รวมช่วงเรือ */
  distanceKm: number
  /** ช่วงบนเรือ นับเป็น กม. จากต้นทาง ไม่คิดแบต */
  ferries: { fromKm: number; toKm: number }[]
}

export type RouteResult =
  | { status: 'ok'; routes: RouteOption[]; snapKm: { from: number; to: number } }
  | { status: 'no-route' }
  /** จุดที่ปักไกลถนนเกินไป */
  | { status: 'too-far-from-road'; snapKm: { from: number; to: number } }

/** ผู้ให้บริการเส้นทางทุกเจ้าต้องทำตามนี้ */
export type FindRoutes = (from: LngLat, to: LngLat) => Promise<RouteResult>

/** ระยะและเวลาขับจากจุดเดียวไปหลายจุด เรียงตามที่ส่งไป null = ไม่มีเส้นทาง */
export type FindDistances = (from: LngLat, to: readonly LngLat[]) => Promise<({ km: number; minutes: number } | null)[]>
