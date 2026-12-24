import { Layer, Marker, Source } from '@vis.gl/react-maplibre'
import { useMemo } from 'react'
import type { LngLat } from '../../../shared/geo/distance.ts'
import type { RouteView } from '../application/route-compare.ts'
import type { MapColors } from './map-base.ts'

export const ROUTE_HIT_LAYER = 'option-hit'

type Props = { routes: readonly RouteView[]; selected: number; color: MapColors }

const collection = <T,>(features: T[]) => ({ type: 'FeatureCollection' as const, features })

/** เส้นทางให้เลือก เส้นที่เลือกอยู่บนสุด แตะเส้นไหนก็เลือกเส้นนั้น */
export function RouteLines({ routes, selected, color }: Props) {
  const data = useMemo(
    () =>
      collection(
        routes
          .map(({ route }, index) => ({ type: 'Feature' as const, properties: { index, on: index === selected }, geometry: { type: 'LineString' as const, coordinates: route.geometry.map((p) => [...p]) } }))
          // วาดตามลำดับ เส้นที่เลือกจึงต้องอยู่ท้าย
          .toSorted((a, b) => Number(a.properties.on) - Number(b.properties.on)),
      ),
    [routes, selected],
  )
  const layout = { 'line-cap': 'round', 'line-join': 'round' } as const
  return (
    <Source id="options" type="geojson" data={data}>
      <Layer id="option-casing" type="line" layout={layout} paint={{ 'line-color': color.surface, 'line-width': 10 }} />
      <Layer id="option-line" type="line" layout={layout} paint={{ 'line-color': ['case', ['get', 'on'], color.sign, color.control], 'line-width': ['case', ['get', 'on'], 6, 5] }} />
      <Layer id={ROUTE_HIT_LAYER} type="line" layout={layout} paint={{ 'line-color': color.sign, 'line-opacity': 0, 'line-width': 32 }} />
    </Source>
  )
}

/** จุดชาร์จที่รถใช้ได้ของทุกเส้น */
export function RouteDots({ routes, selected, color }: Props) {
  const data = useMemo(
    () =>
      collection(
        routes
          .map((r, i) => ({ dots: r.charging?.dots ?? [], on: i === selected }))
          // เส้นที่เลือกวาดทีหลัง จุดที่ใช้ร่วมกันจึงเป็นสีของเส้นนั้น
          .toSorted((a, b) => Number(a.on) - Number(b.on))
          .flatMap(({ dots, on }) => dots.map(({ at }) => ({ type: 'Feature' as const, properties: { on }, geometry: { type: 'Point' as const, coordinates: [...at] } }))),
      ),
    [routes, selected],
  )
  return (
    <Source id="option-dots" type="geojson" data={data}>
      <Layer id="option-dots" type="circle" paint={{ 'circle-radius': 4, 'circle-color': color.surface, 'circle-stroke-width': 2.5, 'circle-stroke-color': ['case', ['get', 'on'], color.sign, color.control] }} />
    </Source>
  )
}

/** กว้างกว่าป้ายที่ยาวสุดเล็กน้อย รวมระยะห่างจากเส้น ขยายตามขนาดตัวอักษร */
const LABEL_REM = 7.8
const LABEL_GAP = 10

type LabelsProps = {
  routes: readonly RouteView[]
  selected: number
  /** ตำแหน่งแนวนอนบนแผนที่ (พิกเซล) และความกว้างแผนที่ */
  place: ((at: LngLat) => { x: number; width: number }) | null
  onSelect: (index: number) => void
}

/** ป้ายชื่อเส้นทาง วางด้านนอกของคู่เส้น ถ้าชิดขอบจอเลื่อนเข้ามาเท่าที่จำเป็น */
export function RouteLabels({ routes, selected, place, onSelect }: LabelsProps) {
  if (!place || routes.length < 2) return null
  const labelPx = LABEL_REM * Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  return routes.map(({ label, route, labelAt }, i) => {
    const { x, width } = place(labelAt)
    // แคบเกินไป ป้ายจะบังเส้นทาง ชื่ออยู่ในการ์ดแล้ว
    if (width < labelPx * 2.2) return null
    const west = routes.every((r) => r.labelAt[0] >= labelAt[0])
    const inward = Math.max(0, labelPx - (west ? x : width - x))
    return (
      <Marker key={label} longitude={labelAt[0]} latitude={labelAt[1]} anchor={west ? 'right' : 'left'} offset={[west ? inward - LABEL_GAP : LABEL_GAP - inward, 0]} style={{ zIndex: i === selected ? 1 : 0 }}>
        <button type="button" onClick={() => onSelect(i)} aria-label={`เลือก${label}`} className={`rounded-lg border-2 border-surface px-2.5 py-1 text-note leading-snug font-semibold text-surface ${i === selected ? 'bg-sign' : 'bg-muted'}`}>
          {label}
          <span className="block">{`${route.distanceKm.toFixed(0)} กม.`}</span>
        </button>
      </Marker>
    )
  })
}

export const EndMarker = ({ name, at }: { name: string; at: LngLat }) => (
  <Marker longitude={at[0]} latitude={at[1]} anchor="center" style={{ pointerEvents: 'none' }}>
    <span className="relative block size-4 rounded-full border-[3px] border-ink bg-surface">
      <span className="absolute top-1/2 left-5 w-max max-w-40 -translate-y-1/2 rounded-md bg-ink px-2 text-note font-medium text-surface">{name}</span>
    </span>
  </Marker>
)
