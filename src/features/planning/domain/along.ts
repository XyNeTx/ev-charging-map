import { nearestPointOnLine } from '@turf/nearest-point-on-line'
import type { MapStation } from '../../stations/domain/merge.ts'
import { distanceKm, type LngLat } from '../../../shared/geo/distance.ts'
import type { RouteOption } from '../../routing/domain/route.ts'

export type OnRoute = {
  station: MapStation
  /** 0 = ขาไป, 1 = ขากลับ */
  leg: number
  /** กม. สะสมทั้งทริป รวมช่วงเรือ */
  km: number
  /** ระยะเส้นตรงจากเส้นทาง ใช้ detourKm แปลงเป็นระยะขับ */
  offKm: number
  /** ห่างเกิน 5 กม. */
  backup: boolean
  /** คาดจากฝั่งถนน null = ไม่ทราบฝั่ง */
  side: 'same' | 'opposite' | null
}

const MAX_OFF_KM = 10
export const NORMAL_OFF_KM = 5
const MAX_SIDE_KM = 1
const END_KM = 0.01
/** ต่ำกว่าค่าจริง (111.2) เล็กน้อย เพื่อให้กรอบกว้างพอเสมอ */
const KM_PER_DEGREE = 110
const CHUNK = 100

type Chunk = { line: LngLat[]; startKm: number; west: number; east: number; south: number; north: number }

/** แบ่งเส้นทางเป็นช่วงสั้นพร้อมกรอบพิกัด กรอบเดียวทั้งเส้นกว้างเกินไปจนเส้นทางไกลคำนวณช้า */
function toChunks(line: readonly LngLat[]): Chunk[] {
  const chunks: Chunk[] = []
  let startKm = 0
  for (let i = 0; i < line.length - 1; i += CHUNK) {
    const part = line.slice(i, i + CHUNK + 1)
    const lats = part.map((p) => p[1])
    const lngs = part.map((p) => p[0])
    const padLat = MAX_OFF_KM / KM_PER_DEGREE
    const south = Math.min(...lats) - padLat
    const north = Math.max(...lats) + padLat
    const padLng = padLat / Math.cos((Math.max(Math.abs(south), Math.abs(north)) * Math.PI) / 180)
    chunks.push({ line: part, startKm, south, north, west: Math.min(...lngs) - padLng, east: Math.max(...lngs) + padLng })
    startKm += part.reduce((sum, p, j) => sum + distanceKm(part[j - 1] ?? p, p), 0)
  }
  return chunks
}

type Nearest = { km: number; offKm: number; left: boolean }

function nearest([lng, lat]: LngLat, chunks: readonly Chunk[]): Nearest | null {
  let best: Nearest | null = null
  for (const c of chunks) {
    if (lng < c.west || lng > c.east || lat < c.south || lat > c.north) continue
    const { totalDistance, pointDistance, segmentIndex } = nearestPointOnLine({ type: 'LineString', coordinates: c.line.map((p) => [...p]) }, [lng, lat]).properties
    if (pointDistance > MAX_OFF_KM || pointDistance >= (best?.offKm ?? Infinity)) continue
    const i = Math.min(segmentIndex, c.line.length - 2)
    const [a, b] = [c.line[i], c.line[i + 1]]
    const left = a !== undefined && b !== undefined && (b[0] - a[0]) * (lat - a[1]) - (b[1] - a[1]) * (lng - a[0]) > 0
    best = { km: c.startKm + totalDistance, offKm: pointDistance, left }
  }
  return best
}

/** ไทยขับชิดซ้าย: ซ้ายของทิศที่วิ่ง = ฝั่งเดียวกัน ตรงปลายเส้นทางไม่มีทิศให้เทียบ */
function sideOf(station: MapStation, { km, offKm, left }: Nearest, legKm: number): OnRoute['side'] {
  if (!station.verified || station.station.coordPrecision === 'venue' || offKm > MAX_SIDE_KM || km < END_KM || km > legKm - END_KM) return null
  return left ? 'same' : 'opposite'
}

type Hit = Nearest & { station: MapStation }

/** หาจุดตามเส้นทางไกลช้า และเส้นเดิมถูกถามซ้ำทั้งตอนเทียบเส้นทางและตอนจัดแผน */
const known = new WeakMap<RouteOption, { stations: readonly MapStation[]; hits: Hit[] }>()

function hitsOn(route: RouteOption, stations: readonly MapStation[]): Hit[] {
  const before = known.get(route)
  if (before?.stations === stations) return before.hits
  const chunks = toChunks(route.geometry)
  const hits = stations.flatMap((station) => {
    const hit = nearest([station.lng, station.lat], chunks)
    return hit ? [{ ...hit, station }] : []
  })
  known.set(route, { stations, hits })
  return hits
}

/** จุดชาร์จที่ห่างเส้นทางไม่เกิน 10 กม. เรียงตามลำดับที่ขับผ่าน จุดเดียวอยู่ได้ทั้งสองขา */
export function stationsAlong(legs: readonly RouteOption[], stations: readonly MapStation[]): OnRoute[] {
  const found: OnRoute[] = []
  let legStart = 0
  for (const [leg, route] of legs.entries()) {
    for (const hit of hitsOn(route, stations)) {
      const { station } = hit
      found.push({ station, leg, km: legStart + hit.km, offKm: hit.offKm, backup: hit.offKm > NORMAL_OFF_KM, side: sideOf(station, hit, route.distanceKm) })
    }
    legStart += route.distanceKm
  }
  return found.toSorted((a, b) => a.km - b.km)
}
