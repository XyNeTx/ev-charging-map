import 'maplibre-gl/dist/maplibre-gl.css'
import { AttributionControl, Layer, Map as MapView, Marker, Source, type MapRef } from '@vis.gl/react-maplibre'
import { Car, Info, MapPin } from 'lucide-react'
import type { ExpressionSpecification } from 'maplibre-gl'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { circleAround, type LngLat } from '../../../shared/geo/distance.ts'
import { boundsOf, pointAtKm, sliceTrack, type Track } from '../../../shared/geo/track.ts'
import { useProgress } from '../../../shared/ui/use-progress.ts'
import { useReducedMotion } from '../../../shared/ui/use-media.ts'
import { brandOf } from '../../stations/domain/brand.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import type { Connector } from '../../stations/domain/schema.ts'
import { isConfirmed } from '../../stations/domain/usable.ts'
import { forCar, pinText } from '../../stations/ui/labels.ts'
import { PIN_PIXEL_RATIO, pinImageId, pinImages } from '../../stations/ui/pin-image.ts'
import type { RoutePart, StationDot, StopPin } from '../application/map-view.ts'
import type { RouteView } from '../application/route-compare.ts'
import { paintBase, readColors, THAILAND, WORKER_URL } from './map-base.ts'
import { EndMarker, ROUTE_HIT_LAYER, RouteDots, RouteLabels, RouteLines } from './route-layers.tsx'

const DRAW_MS = 800
const DRIVE_MS = 1500
const ZOOM_MS = 400
/** เผื่อความสูงหมุดด้านบน และเครดิตกับคำอธิบายสีด้านล่าง */
const PADDING = { top: 64, left: 40, right: 40, bottom: 112 }
/** หน้าใกล้ฉันมีแถบตัวกรองลอยอยู่บนแผนที่ */
const NEAR_PADDING = { ...PADDING, top: 84 }

/** หน้าแผนเห็นทั้งเส้นทางก่อน หมุดทุกสถานีจึงขึ้นเมื่อซูมเข้าไปแล้ว */
const PLAN_PINS_ZOOM = 8
const CLUSTER_ZOOM = 2
const TAP_LAYERS = ['station-pins', 'station-clusters', ROUTE_HIT_LAYER]

export type TripMapProps = {
  stations: readonly MapStation[]
  /** หัว DC ของรถ null = ยังไม่ได้เลือกรถ */
  connector: Connector | null
  styleUrl: string
  ends: readonly { name: string; at: LngLat }[]
  /** ตำแหน่งจาก GPS แสดงวงความคลาดเคลื่อน */
  me: { at: LngLat; accuracyM?: number } | null
  /** หน้าใกล้ฉัน ไม่แสดงเส้นทาง */
  nearby: boolean
  /** แบตไปได้ถึงไหนแบบเส้นตรง null = ไม่รู้ */
  reach: { at: LngLat; radiusKm: number } | null
  track: Track | null
  /** เส้นทางให้เลือก ว่าง = ไม่ได้อยู่ในหน้าวางแผน */
  choices: readonly RouteView[]
  chosen: number
  onChoose: (index: number) => void
  parts: readonly RoutePart[]
  /** ช่วงที่กางอยู่ในแผน */
  open: { fromKm: number; toKm: number } | null
  pins: readonly StopPin[]
  dots: readonly StationDot[]
  /** หน้าแผน: เส้นทางวาดพร้อมรถวิ่งนำ */
  planning: boolean
  /** เปลี่ยนเมื่อเส้นทางเปลี่ยน */
  routeKey: string
  /** false = ถูกแผงบังอยู่ */
  visible: boolean
  picking: boolean
  /** ที่เดิมของช่องที่กำลังเลือก null = เริ่มจากทั้งประเทศ */
  pickNear: LngLat | null
  /** จุดที่แตะไว้ ยังไม่ยืนยัน */
  spot: LngLat | null
  onPick: (at: LngLat) => void
  onOpenStop: (number: number) => void
  onOpenStation: (key: string) => void
  onFail: () => void
}

/** ม. ต่อพิกเซลที่ซูม 0 บนเส้นศูนย์สูตร */
const METERS_PER_PIXEL = 78_271.5
const MAX_ZOOM = 24

const lines = (parts: LngLat[][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: parts.map((l) => l.map((p) => [...p])) } })

export function TripMap({ stations, connector, styleUrl, ends, me, nearby, reach, track, choices, chosen, onChoose, parts, open, pins, dots, planning, routeKey, visible, picking, pickNear, spot, onPick, onOpenStop, onOpenStation, onFail }: TripMapProps) {
  const map = useRef<MapRef>(null)
  /** style พร้อม เริ่มซูมและวาดเส้นได้ ไม่ต้องรอภาพแผนที่ครบ */
  const [ready, setReady] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [color] = useState(readColors)
  const reduced = useReducedMotion()
  const progress = useProgress(`${ready} ${planning} ${routeKey}`, planning ? DRIVE_MS : DRAW_MS)
  const shownKm = (track?.totalKm ?? 0) * (ready ? progress : 1)

  const drawn = useMemo(() => {
    const cut = (kinds: readonly RoutePart['kind'][], uptoKm: number) => lines(track ? parts.filter((p) => kinds.includes(p.kind) && p.fromKm < uptoKm).flatMap((p) => sliceTrack(track, p.fromKm, Math.min(p.toKm, uptoKm))) : [])
    return { casing: cut(['route', 'low'], shownKm), route: cut(['route'], shownKm), low: cut(['low'], shownKm), after: cut(['after'], shownKm) }
  }, [track, parts, shownKm])
  const opened = useMemo(() => (track && open ? sliceTrack(track, open.fromKm, open.toKm) : []), [track, open])
  const dotData = useMemo(
    () => ({ type: 'FeatureCollection' as const, features: dots.map(({ at, verified }) => ({ type: 'Feature' as const, properties: { verified }, geometry: { type: 'Point' as const, coordinates: [...at] } })) }),
    [dots],
  )

  const stationData = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: stations.map((s) => ({
        type: 'Feature' as const,
        properties: { key: s.key, pin: pinImageId(brandOf(s), isConfirmed(s)), text: pinText(forCar(s, connector)) },
        geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] },
      })),
    }),
    [stations, connector],
  )
  const ring = useMemo(() => (reach && reach.radiusKm > 0 ? circleAround(reach.at, reach.radiusKm) : []), [reach])
  const ringShape = useMemo(() => ({ type: 'Polygon' as const, coordinates: ring.length > 0 ? [ring.map((p) => [...p])] : [] }), [ring])
  /** จุดที่แบตไปไม่ถึงจางลง */
  const inReach: ExpressionSpecification | number = ring.length > 0 ? ['case', ['within', ringShape], 1, 0.3] : 1
  const stationLayer = { minzoom: planning || choices.length > 0 ? PLAN_PINS_ZOOM : 0 }
  const stationLayout = { visibility: picking ? ('none' as const) : ('visible' as const) }
  const meData = useMemo(() => ({ type: 'FeatureCollection' as const, features: me ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: [...me.at] } }] : [] }), [me])
  /** รัศมีเป็นพิกเซลที่ซูม 0 */
  const accuracy = me ? (me.accuracyM ?? 0) / (METERS_PER_PIXEL * Math.cos((me.at[1] * Math.PI) / 180)) : 0
  /** เปลี่ยนเมื่อแผนที่ขยับเสร็จ ให้ป้ายเส้นทางคิดที่วางใหม่ */
  const [place, setPlace] = useState<((at: LngLat) => { x: number; width: number }) | null>(null)
  function measure() {
    const current = map.current
    if (current) setPlace(() => (at: LngLat) => ({ x: current.project([...at]).x, width: current.getContainer().clientWidth }))
  }
  const [pointing, setPointing] = useState(false)

  const focus = useMemo(() => {
    if (picking) return (pickNear && boundsOf([pickNear])) ?? THAILAND
    if (nearby) return boundsOf(ring.length > 0 ? ring : ends.map((e) => e.at)) ?? THAILAND
    const shown = opened.length > 0 ? opened.flat() : choices.length > 0 ? choices.flatMap((c) => c.route.geometry) : track ? track.legs.flatMap((l) => l.line) : ends.map((e) => e.at)
    return boundsOf(shown) ?? THAILAND
  }, [opened, track, choices, ends, picking, pickNear, nearby, ring])
  const focusKey = `${focus.join()} ${visible}`
  const fitted = useRef('')
  useEffect(() => {
    // ถูกบังตอนกำลังเลื่อน ขนาดแผนที่เปลี่ยนกลางคันแล้วจุดหมายจะเพี้ยน กลับมาต้องจัดใหม่
    if (!visible && map.current?.isMoving()) fitted.current = ''
    if (!ready || !visible || fitted.current === focusKey) return
    fitted.current = focusKey
    // เปิดจากที่ถูกบังอยู่ ขนาดเพิ่งเปลี่ยน
    map.current?.resize()
    map.current?.fitBounds(focus, { padding: nearby ? NEAR_PADDING : PADDING, maxZoom: 12, duration: reduced ? 0 : ZOOM_MS })
  }, [ready, visible, focus, focusKey, reduced, nearby])

  const car = planning && track && progress < 1 ? pointAtKm(track, shownKm) : null
  const legend = [
    { name: 'แบตพอ', color: 'bg-sign' },
    ...(parts.some((p) => p.kind === 'low') ? [{ name: 'แบตเหลือน้อย', color: 'bg-[repeating-linear-gradient(90deg,var(--color-unsure)_0_7px,transparent_7px_10px)]' }] : []),
    ...(parts.some((p) => p.kind === 'after') ? [{ name: 'ไม่พบจุดชาร์จต่อ', color: 'bg-control' }] : []),
  ]
  return (
    <MapView
      ref={map}
      mapStyle={styleUrl}
      workerUrl={WORKER_URL}
      initialViewState={{ bounds: THAILAND, fitBoundsOptions: { padding: 12 } }}
      attributionControl={false}
      dragRotate={false}
      touchPitch={false}
      cursor={picking ? 'crosshair' : pointing ? 'pointer' : 'grab'}
      interactiveLayerIds={TAP_LAYERS}
      onMouseEnter={() => setPointing(true)}
      onMouseLeave={() => setPointing(false)}
      onStyleData={({ target }) => {
        if (ready) return
        target.touchZoomRotate.disableRotation()
        paintBase(target, color)
        // styledata ยิงซ้ำได้ก่อน ready จะเปลี่ยน
        const colors = { surface: color.surface, verified: color.sign, unverified: color.unsure }
        for (const { id, image } of pinImages(colors, getComputedStyle(document.body).fontFamily)) if (!target.hasImage(id)) target.addImage(id, image, { pixelRatio: PIN_PIXEL_RATIO })
        setReady(true)
      }}
      onLoad={() => setLoaded(true)}
      onMoveEnd={measure}
      // ภาพบางแผ่นหรือ error หลังโหลดแล้ว แผนที่ยังใช้ได้
      onError={(e) => {
        if (!loaded && !('sourceId' in e)) onFail()
      }}
      onClick={(e) => {
        if (picking) {
          onPick([e.lngLat.lng, e.lngLat.lat])
          return
        }
        const hit = e.features?.[0]
        if (hit?.layer.id === 'station-clusters') map.current?.easeTo({ center: e.lngLat, zoom: e.target.getZoom() + CLUSTER_ZOOM, duration: reduced ? 0 : ZOOM_MS })
        const key: unknown = hit?.properties['key']
        if (typeof key === 'string') onOpenStation(key)
        const index: unknown = hit?.properties['index']
        if (typeof index === 'number') onChoose(index)
      }}
    >
      <AttributionControl compact={false} position="bottom-left" />
      {ring[0] && (
        <Marker longitude={ring[0][0]} latitude={ring[0][1]} anchor="center" style={{ pointerEvents: 'none' }}>
          <span className="block w-max rounded-md border-2 border-surface bg-sign px-2 text-note font-semibold text-surface">แบตไปถึงราวตรงนี้</span>
        </Marker>
      )}
      {/* ทุกชั้นต้องสร้างพร้อมกันแม้ยังว่าง เพราะชั้นที่สร้างทีหลังจะทับชั้นก่อน */}
      <Source id="me" type="geojson" data={meData}>
        <Layer id="me" type="circle" paint={{ 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 0, accuracy, MAX_ZOOM, accuracy * 2 ** MAX_ZOOM], 'circle-color': color.info, 'circle-opacity': 0.15, 'circle-stroke-color': color.info, 'circle-stroke-width': 2 }} />
      </Source>
      <Source id="reach" type="geojson" data={ringShape}>
        <Layer id="reach-area" type="fill" paint={{ 'fill-color': color.sign, 'fill-opacity': 0.1 }} />
        <Layer id="reach-edge" type="line" paint={{ 'line-color': color.sign, 'line-width': 3, 'line-dasharray': [2, 1.5] }} />
      </Source>
      <Source id="stations" type="geojson" data={stationData} cluster clusterRadius={46} clusterMaxZoom={10}>
        <Layer id="station-clusters" type="circle" filter={['has', 'point_count']} {...stationLayer} layout={stationLayout} paint={{ 'circle-color': color.surface, 'circle-stroke-color': color.ink, 'circle-stroke-width': 3, 'circle-radius': ['step', ['get', 'point_count'], 16, 20, 20, 100, 25], 'circle-opacity': inReach, 'circle-stroke-opacity': inReach }} />
        <Layer id="station-counts" type="symbol" filter={['has', 'point_count']} {...stationLayer} layout={{ ...stationLayout, 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-allow-overlap': true }} paint={{ 'text-color': color.ink, 'text-opacity': inReach }} />
        <Layer
          id="station-pins"
          type="symbol"
          filter={['!', ['has', 'point_count']]}
          {...stationLayer}
          layout={{ ...stationLayout, 'icon-image': ['get', 'pin'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'text-field': ['get', 'text'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, 0.2], 'text-optional': true }}
          paint={{ 'text-color': color.ink, 'text-halo-color': color.surface, 'text-halo-width': 2, 'text-opacity': inReach, 'icon-opacity': inReach }}
        />
      </Source>
      <RouteLines routes={choices} selected={chosen} color={color} />
      <Source id="after" type="geojson" data={drawn.after}>
        <Layer id="after" type="line" paint={{ 'line-color': color.control, 'line-width': 4, 'line-dasharray': [1.5, 1.5] }} />
      </Source>
      <Source id="casing" type="geojson" data={drawn.casing}>
        <Layer id="casing" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': color.surface, 'line-width': 10 }} />
      </Source>
      <Source id="route" type="geojson" data={drawn.route}>
        <Layer id="route" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': color.sign, 'line-width': 5 }} />
      </Source>
      <Source id="low" type="geojson" data={drawn.low}>
        <Layer id="low" type="line" paint={{ 'line-color': color.unsure, 'line-width': 6, 'line-dasharray': [2, 0.8] }} />
      </Source>
      <Source id="open" type="geojson" data={lines(opened)}>
        <Layer id="open" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': color.caution, 'line-width': 3 }} />
      </Source>
      <Source id="dots" type="geojson" data={dotData}>
        <Layer id="dots" type="circle" paint={{ 'circle-radius': 3.5, 'circle-color': color.surface, 'circle-stroke-width': 2, 'circle-stroke-color': ['case', ['get', 'verified'], color.sign, color.unsure] }} />
      </Source>
      <RouteDots routes={choices} selected={chosen} color={color} />
      <RouteLabels routes={choices} selected={chosen} place={place} onSelect={onChoose} />
      {ends.map((end) =>
        nearby ? (
          <Marker key={end.at.join()} longitude={end.at[0]} latitude={end.at[1]} anchor="center" style={{ pointerEvents: 'none' }}>
            <span className="block size-5 rounded-full border-4 border-surface bg-info outline-2 outline-info">
              <span className="sr-only">{end.name}</span>
            </span>
          </Marker>
        ) : (
          <EndMarker key={`${end.name} ${end.at.join()}`} name={end.name} at={end.at} />
        ),
      )}
      {spot && (
        <Marker longitude={spot[0]} latitude={spot[1]} anchor="bottom" style={{ pointerEvents: 'none' }}>
          <MapPin aria-hidden size={44} className="fill-caution text-ink" />
        </Marker>
      )}
      {pins
        .filter((p) => p.km <= shownKm)
        .map(({ key, at, verified, numbers }) => (
          <Marker key={key} longitude={at[0]} latitude={at[1]} anchor="bottom">
            <button type="button" onClick={() => onOpenStop(numbers[0] ?? 1)} aria-label={`จุดแวะที่ ${numbers.join(' และ ')}`} className="pin grid min-w-11 justify-items-center">
              <span className={`grid h-9 min-w-9 place-items-center rounded-lg border-2 border-surface px-1 font-bold text-surface outline-2 ${verified ? 'bg-sign outline-sign' : 'border-dashed bg-unsure outline-unsure'}`}>{numbers.join(', ')}</span>
              <span aria-hidden className="h-3.5 w-1.5 bg-[#6b7177]" />
            </button>
          </Marker>
        ))}
      {car && (
        <Marker longitude={car[0]} latitude={car[1]} anchor="center" style={{ pointerEvents: 'none' }}>
          <span className="grid size-8 place-items-center rounded-full bg-ink text-surface">
            <Car aria-hidden size={18} />
          </span>
        </Marker>
      )}
      {!picking && nearby && (
        <Legend title="สีหมุด">
          <li className="flex items-center gap-2">
            <span aria-hidden className="size-4 rounded border-2 border-sign" />
            ยืนยันแล้ว
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className="size-4 rounded border-2 border-dashed border-unsure" />
            ยังไม่ยืนยัน
          </li>
        </Legend>
      )}
      {track && !nearby && (
        <Legend title="สีเส้นทาง">
          {legend.map(({ name, color: line }) => (
            <li key={name} className="flex items-center gap-2">
              <span aria-hidden className={`h-1.5 w-6 rounded-full ${line}`} />
              {name}
            </li>
          ))}
        </Legend>
      )}
    </MapView>
  )
}

/** คำอธิบายสี พับไว้ไม่ให้บังแผนที่ */
const Legend = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="fold absolute bottom-10 left-2 rounded-control border-[1.5px] border-ink bg-surface px-3 text-note">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-medium">
      <Info aria-hidden size={16} />
      {title}
    </summary>
    <ul className="grid gap-1 pb-2">{children}</ul>
  </details>
)

export default TripMap
