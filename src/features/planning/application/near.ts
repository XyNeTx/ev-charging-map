import { distanceKm, type LngLat } from '../../../shared/geo/distance.ts'
import type { FindDistances } from '../../routing/domain/route.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import type { Connector } from '../../stations/domain/schema.ts'
import { canUse, isConfirmed } from '../../stations/domain/usable.ts'
import { detourKm, straightKm } from '../domain/battery.ts'

const NEAR_LIMIT = 15

const placeOf = (s: MapStation): LngLat => [s.lng, s.lat]

/** ใกล้สุดแบบเส้นตรง ค่อยเรียงตามระยะขับจริงทีหลัง */
export function nearestStations(stations: readonly MapStation[], at: LngLat): MapStation[] {
  return stations
    .map((station) => ({ station, km: distanceKm(at, placeOf(station)) }))
    .toSorted((a, b) => a.km - b.km)
    .slice(0, NEAR_LIMIT)
    .map(({ station }) => station)
}

/** แบตตอนนี้ไปได้ถึงไหน บนทางราบ โดยยังเหลือเท่าที่ผู้ใช้อยากเผื่อไว้ เป็นวงกลม จึงไม่รู้ว่ามีทะเลหรือทางอ้อมไหม */
export type Reach = {
  at: LngLat
  /** ระยะขับ */
  km: number
  /** รัศมีเส้นตรงบนแผนที่ */
  radiusKm: number
  /** จุดในระยะ */
  inside: readonly MapStation[]
  /** ในนั้นมีกี่จุดที่ยืนยันแล้วว่าหัวตรงกับรถ */
  usable: number
}

type Battery = { startPercent: number; reservePercent: number; kmPerPercent: number }

export function reachFrom(at: LngLat, stations: readonly MapStation[], connector: Connector | null, { startPercent, reservePercent, kmPerPercent }: Battery): Reach {
  const km = Math.max(0, (startPercent - reservePercent) * kmPerPercent)
  const radiusKm = straightKm(km)
  const inside = stations.filter((s) => distanceKm(at, placeOf(s)) <= radiusKm)
  return { at, km, radiusKm, inside, usable: inside.filter((s) => isConfirmed(s) && s.caution === null && canUse(s, connector)).length }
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

/** ระยะประมาณจากเส้นตรง ใช้ก่อนรู้เส้นทางจริง */
export const estimateNear = (at: LngLat, station: MapStation): Near => ({ station, km: detourKm(distanceKm(at, placeOf(station))), minutes: null })

/** เรียงตามระยะขับจริง หาไม่ได้จึงใช้เส้นตรง x 1.3 */
export function createNearFinder(findDistances: FindDistances): FindNear {
  return async (at, stations) => {
    try {
      const drives = await findDistances(at, stations.map(placeOf))
      return { estimated: false, list: byKm(stations.flatMap((station, i) => (drives[i] ? [{ station, ...drives[i] }] : []))) }
    } catch {
      return { estimated: true, list: byKm(stations.map((station) => estimateNear(at, station))) }
    }
  }
}
