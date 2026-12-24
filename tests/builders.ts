import type { Candidate, OsmStation, Station } from '../src/features/stations/domain/schema.ts'
import type { StationSets } from '../src/features/stations/domain/sets.ts'
import type { RouteOption } from '../src/features/routing/domain/route.ts'

const LAT = 14
const LNG = 100
const KM_PER_LAT = (Math.PI * 6371.0088) / 180

/** ข้อมูลสมมติสำหรับ test เท่านั้น ห้ามนำไปใส่ data/ */
export function station(over: Partial<Station> = {}): Station {
  return {
    id: 'test-a',
    osmId: null,
    name: 'สถานีทดสอบ',
    operator: 'ผู้ให้บริการทดสอบ',
    placeName: null,
    placeType: 'gas',
    lat: 14.8,
    lng: 100.65,
    coordPrecision: 'exact',
    access: 'public',
    chargers: [{ type: 'DC', connector: 'CCS2', kw: 120, count: 2 }],
    openHours: null,
    parkingNote: null,
    note: null,
    status: 'active',
    sources: [{ url: 'https://example.com/a', publisher: 'ทดสอบ', license: 'ทดสอบ', supports: ['coordinates', 'chargers', 'access', 'status'], checkedAt: '2026-12-01T09:00:00+07:00' }],
    ownerVerifiedAt: null,
    ...over,
  }
}

export function candidate(over: Partial<Candidate> = {}): Candidate {
  return { id: 'test-c', osmId: null, name: 'จุดรอตรวจ', operator: null, lat: 16.42, lng: 101.16, reason: 'ทดสอบ', sources: [], foundAt: '2026-12-01T09:00:00+07:00', status: 'pending', ...over }
}

/** ถนนตรงขึ้นเหนือจาก lat 14 มีจุดทุก 1 กม. */
export function northRoute(km: number, ferries: RouteOption['ferries'] = []): RouteOption {
  return { geometry: Array.from({ length: km + 1 }, (_, i) => [LNG, LAT + i / KM_PER_LAT] as const), distanceKm: km, ferries }
}

export const reversed = (route: RouteOption): RouteOption => ({ ...route, geometry: route.geometry.toReversed() })

/** พิกัดข้างถนน northRoute: กม. ที่เท่าไร และห่างไปทางตะวันออกกี่ กม. (ติดลบ = ตะวันตก) */
export function beside(km: number, eastKm = 0): { lat: number; lng: number } {
  const lat = LAT + km / KM_PER_LAT
  return { lat, lng: LNG + eastKm / (KM_PER_LAT * Math.cos((lat * Math.PI) / 180)) }
}

export function osmStation(over: Partial<OsmStation> = {}): OsmStation {
  return { osmId: 'node/1', name: null, operator: null, lat: 14.8, lng: 100.65, access: 'public', chargers: [{ type: 'DC', connector: 'CCS2', kw: null, count: 1 }], openHours: null, osmEditedAt: null, ...over }
}

export function stationSets(over: Partial<StationSets> = {}): StationSets {
  const source = { license: 'ทดสอบ', url: 'https://example.com', release: '1' }
  return {
    checked: [],
    candidates: [],
    osm: { license: 'ODbL 1.0, © OpenStreetMap contributors', importedAt: null, osmTimestamp: null, stations: [] },
    open: { sources: { alltheplaces: source, foursquare: source, overture: source }, stations: [] },
    places: { license: 'ODbL 1.0, © OpenStreetMap contributors', sources: [{ name: 'ทดสอบ', ...source }], stations: [] },
    external: [],
    ...over,
  }
}
