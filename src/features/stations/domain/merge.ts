import { distanceKm } from '../../../shared/geo/distance.ts'
import type { Candidate, OsmStation, Station } from './schema.ts'

type Shared = Pick<Station, 'operator' | 'lat' | 'lng' | 'access' | 'chargers' | 'openHours'>

/** จุดชาร์จที่เว็บใช้ มาจากไฟล์เดียวทั้งจุด ไม่ผสมทีละ field */
export type MapStation = Shared &
  (
    | { verified: true; key: string; name: string; station: Station }
    | { verified: false; key: string; name: string | null; osmEditedAt: string | null }
  )

const SAME_PLACE_KM = 0.1
const operatorKey = (operator: string | null) => operator?.toLowerCase().replace(/[\s.\-_]/g, '') ?? null

const shared = ({ operator, lat, lng, access, chargers, openHours }: Shared): Shared => ({ operator, lat, lng, access, chargers, openHours })

function samePlace(s: Station, o: OsmStation): boolean {
  if (s.osmId === o.osmId) return true
  const operator = operatorKey(s.operator)
  return operator !== null && operator === operatorKey(o.operator) && distanceKm([s.lng, s.lat], [o.lng, o.lat]) <= SAME_PLACE_KM
}

/** จุดใน OSM ที่ตรวจแล้วว่าไม่มีจริง */
export const rejectedOsmIds = (candidates: readonly Candidate[]): ReadonlySet<string> =>
  new Set(candidates.flatMap((c) => (c.status === 'rejected' && c.osmId !== null ? [c.osmId] : [])))

/** จุดที่ตรวจแล้วแทนที่คู่ของมันใน OSM เสมอ รวมถึงจุดที่ปิดไปแล้ว เพื่อไม่ให้โผล่กลับมา */
export function mergeStations(stations: readonly Station[], osm: readonly OsmStation[], rejected: ReadonlySet<string>): MapStation[] {
  return [
    ...stations.filter((s) => s.status !== 'closed').map((s): MapStation => ({ ...shared(s), verified: true, key: s.id, name: s.name, station: s })),
    ...osm
      .filter((o) => !rejected.has(o.osmId) && !stations.some((s) => samePlace(s, o)))
      .map((o): MapStation => ({ ...shared(o), verified: false, key: o.osmId, name: o.name, osmEditedAt: o.osmEditedAt })),
  ]
}
