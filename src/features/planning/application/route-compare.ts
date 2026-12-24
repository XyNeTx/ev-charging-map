import type { LngLat } from '../../../shared/geo/distance.ts'
import { apartAt } from '../../routing/domain/label.ts'
import type { RouteOption } from '../../routing/domain/route.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { canAdd, canUse, isConfirmed, matchingChargers } from '../../stations/domain/usable.ts'
import { widestGap } from '../domain/gaps.ts'
import { createTrip, type Trip } from '../domain/trip.ts'
import type { StationDot } from './map-view.ts'

/** จุดชาร์จตามเส้นทางที่ใช้กับรถได้ ห่างทางไม่เกิน 5 กม. */
export type RouteCharging = {
  stations: number
  /** เฉพาะที่รู้จำนวน */
  heads: number
  /** มีจุดที่ไม่รู้จำนวนหัว จำนวนจริงจึงมากกว่านี้ */
  moreHeads: boolean
  /** ระยะขับไกลสุดที่ไม่พบจุดที่รู้ว่าใช้กับรถนี้ได้ */
  gapKm: number
  /** จุดที่ไม่รู้ชนิดหัว ไม่ได้นับรวม */
  unknown: number
  dots: StationDot[]
}

export type RouteView = {
  label: string
  route: RouteOption
  /** ที่วางป้ายชื่อบนแผนที่ */
  labelAt: LngLat
  /** null = ยังไม่ได้เลือกรถ */
  charging: RouteCharging | null
}

type Settings = Pick<Trip, 'dcConnector' | 'kmPerPercent' | 'reservePercent' | 'now'>

function chargingOf(route: RouteOption, stations: readonly MapStation[], settings: Settings): RouteCharging {
  const trip = createTrip([route], stations, { ...settings, startPercent: 0 })
  const near = [...new Map(trip.points.filter((p) => !p.backup).map((p) => [p.station.key, p.station])).values()]
  const usable = near.filter((s) => canUse(s, trip.dcConnector))
  const counts = usable.flatMap((s) => matchingChargers(s, trip.dcConnector).map((c) => c.count))
  return {
    stations: usable.length,
    heads: counts.reduce<number>((sum, n) => sum + (n ?? 0), 0),
    moreHeads: counts.includes(null),
    gapKm: widestGap(trip),
    unknown: near.filter((s) => canAdd(s, trip.dcConnector)).length - usable.length,
    dots: usable.map((s) => ({ at: [s.lng, s.lat], verified: isConfirmed(s) })),
  }
}

export function compareRoutes(routes: readonly RouteOption[], labels: readonly string[], stations: readonly MapStation[], settings: Settings | null): RouteView[] {
  return routes.map((route, i) => ({
    label: labels[i] ?? '',
    route,
    labelAt: apartAt(
      route,
      routes.filter((r) => r !== route),
    ),
    charging: settings && chargingOf(route, stations, settings),
  }))
}
