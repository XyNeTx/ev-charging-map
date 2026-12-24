import { brandOf, type BrandId } from '../../stations/domain/brand.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { hasFood, type PlaceKind } from '../../stations/domain/place.ts'
import type { Charger, Connector } from '../../stations/domain/schema.ts'
import { canUse, connectorUnknown, hasLimitedHours, isAcOnly, isConfirmed, isOpen, matchingChargers, ratedKw, unknownDcChargers } from '../../stations/domain/usable.ts'

/** car = หัว DC ตรงกับรถ, unknown = ไม่รู้ชนิดหัว, ac = ชาร์จช้า */
export type HeadKind = 'car' | 'unknown' | 'ac'

export type NearFilter = {
  /** เฉพาะจุดที่แบตตอนนี้ไปถึง คิดแยกเพราะขึ้นกับตำแหน่งและแบต */
  reachable: boolean
  /** ว่าง = ทุกแบบ */
  heads: readonly HeadKind[]
  /** 0 = ไม่กรอง */
  minKw: number
  minHeads: number
  brands: readonly BrandId[]
  places: readonly PlaceKind[]
  /** มีร้านหรือของกินในระยะเดิน */
  food: boolean
  allDay: boolean
  verified: boolean
}

export const NO_NEAR_FILTER: NearFilter = { reachable: false, heads: [], minKw: 0, minHeads: 0, brands: [], places: [], food: false, allDay: false, verified: false }

/** จำนวนเรื่องที่กรองอยู่ */
export const activeFilters = ({ reachable, heads, minKw, minHeads, brands, places, food, allDay, verified }: NearFilter) => [reachable, heads.length > 0, minKw > 0, minHeads > 0, brands.length > 0, places.length > 0, food, allDay, verified].filter(Boolean).length

const isAc = (c: Charger) => c.type === 'AC'

function hasKind(s: MapStation, kind: HeadKind, connector: Connector | null): boolean {
  if (kind === 'car') return canUse(s, connector)
  return isOpen(s) && (kind === 'unknown' ? connectorUnknown(s, connector) : s.chargers.some(isAc))
}

function chargersOf(s: MapStation, kind: HeadKind, connector: Connector | null): readonly Charger[] {
  if (kind === 'car') return matchingChargers(s, connector)
  if (kind === 'ac') return s.chargers.filter(isAc)
  return connectorUnknown(s, connector) ? unknownDcChargers(s) : []
}

/** กรองทุกอย่างยกเว้น reachable จุดที่มีแต่ AC เห็นเมื่อเลือก AC เท่านั้น ไม่รู้ค่าไหน = ไม่ผ่านตัวกรองของค่านั้น */
export function filterStations(stations: readonly MapStation[], filter: NearFilter, connector: Connector | null): readonly MapStation[] {
  const { heads, minKw, minHeads, brands, places, food, allDay, verified } = filter
  /** ความเร็วและจำนวนหัวดูจากหัวแบบที่เลือกไว้เท่านั้น */
  const relevant = (s: MapStation) => (heads.length === 0 ? s.chargers.filter((c) => !isAc(c)) : heads.flatMap((kind) => chargersOf(s, kind, connector)))
  return stations.filter(
    (s) =>
      (heads.length === 0 ? !isAcOnly(s) : heads.some((kind) => hasKind(s, kind, connector))) &&
      (minKw === 0 || relevant(s).some((c) => ratedKw(c) >= minKw)) &&
      (minHeads === 0 || relevant(s).reduce((sum, c) => sum + (c.count ?? 0), 0) >= minHeads) &&
      (brands.length === 0 || brands.includes(brandOf(s))) &&
      (places.length === 0 || (s.place !== null && s.sure && places.includes(s.place))) &&
      (!food || hasFood(s)) &&
      (!allDay || (s.openHours !== null && !hasLimitedHours(s))) &&
      (!verified || isConfirmed(s)),
  )
}

export type BrandChoice = { id: BrandId; name: string; stations: number }

/** ผู้ให้บริการทุกเจ้าที่มีในข้อมูล เจ้าที่มีมากสุดก่อน ชื่อใช้คำที่พบบ่อยสุดของเจ้านั้น */
export function brandChoices(stations: readonly MapStation[]): BrandChoice[] {
  const brands = new Map<BrandId, Map<string, number>>()
  for (const s of stations) {
    const id = brandOf(s)
    const names = brands.get(id) ?? new Map<string, number>()
    const name = s.operator ?? ''
    names.set(name, (names.get(name) ?? 0) + 1)
    brands.set(id, names)
  }
  return [...brands]
    .map(([id, names]) => {
      const [common] = [...names].filter(([name]) => name !== '').toSorted((a, b) => b[1] - a[1])
      return { id, name: id === 'other' ? 'เจ้าอื่นและไม่ทราบ' : (common?.[0] ?? id), stations: [...names.values()].reduce((a, b) => a + b, 0) }
    })
    .toSorted((a, b) => Number(a.id === 'other') - Number(b.id === 'other') || b.stations - a.stations)
}
