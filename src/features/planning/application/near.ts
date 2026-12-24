import { distanceKm, type LngLat } from '../../../shared/geo/distance.ts'
import type { FindDistances } from '../../routing/domain/route.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import type { Connector } from '../../stations/domain/schema.ts'
import { canAdd, canUse } from '../../stations/domain/usable.ts'
import { detourKm } from '../domain/battery.ts'
import { passes, type StationFilter } from './plan-view.ts'

const NEAR_LIMIT = 15
const OPERATORS_WITHIN_KM = 100

const placeOf = (s: MapStation): LngLat => [s.lng, s.lat]

/** จุดที่รถใช้ได้ ใกล้สุดแบบเส้นตรงหลังกรอง withUnknown = รวมจุดที่ไม่รู้ชนิดหัว */
export function nearestStations(stations: readonly MapStation[], at: LngLat, connector: Connector | null, filter: StationFilter, withUnknown: boolean): MapStation[] {
  const allowed = withUnknown ? canAdd : canUse
  return stations
    .filter((s) => allowed(s, connector) && passes(s, connector, filter))
    .map((station) => ({ station, km: distanceKm(at, placeOf(station)) }))
    .toSorted((a, b) => a.km - b.km)
    .slice(0, NEAR_LIMIT)
    .map(({ station }) => station)
}

/** ผู้ให้บริการให้เลือกกรอง เฉพาะเจ้าที่มีจุดในระยะขับไหว */
export function operatorsNear(stations: readonly MapStation[], at: LngLat, connector: Connector | null, withUnknown: boolean): string[] {
  const allowed = withUnknown ? canAdd : canUse
  const near = stations.filter((s) => allowed(s, connector) && distanceKm(at, placeOf(s)) <= OPERATORS_WITHIN_KM)
  return [...new Set(near.flatMap((s) => s.operator ?? []))].toSorted((a, b) => a.localeCompare(b, 'th'))
}

export type Near = {
  station: MapStation
  km: number
  /** เวลาขับ ไม่รวมรถติด null = ไม่รู้ เพราะระยะเป็นค่าประมาณ */
  minutes: number | null
}
export type NearList = {
  list: Near[]
  /** ระยะมาจากเส้นตรง ไม่ใช่ถนนจริง */
  estimated: boolean
}
export type FindNear = (at: LngLat, stations: readonly MapStation[]) => Promise<NearList>

const byKm = (list: readonly Near[]) => list.toSorted((a, b) => a.km - b.km)

/** เรียงตามระยะขับจริง หาไม่ได้จึงใช้เส้นตรง x 1.3 */
export function createNearFinder(findDistances: FindDistances): FindNear {
  return async (at, stations) => {
    try {
      const drives = await findDistances(at, stations.map(placeOf))
      return { estimated: false, list: byKm(stations.flatMap((station, i) => (drives[i] ? [{ station, ...drives[i] }] : []))) }
    } catch {
      return { estimated: true, list: byKm(stations.map((station) => ({ station, km: detourKm(distanceKm(at, placeOf(station))), minutes: null }))) }
    }
  }
}
