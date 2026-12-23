import 'maplibre-gl/dist/maplibre-gl.css'
import { AttributionControl, Layer, Map as MapView, Marker, Source, type MapRef } from '@vis.gl/react-maplibre'
import { Car } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { LngLat } from '../../../shared/geo/distance.ts'
import { boundsOf, pointAtKm, sliceTrack, type Bounds, type Track } from '../../../shared/geo/track.ts'
import { useProgress } from '../../../shared/ui/use-progress.ts'
import { useReducedMotion } from '../../../shared/ui/use-media.ts'
import type { RoutePart, StationDot, StopPin } from '../application/map-view.ts'

const THAILAND: Bounds = [97.3, 5.6, 105.7, 20.5]
/** MapLibre ใช้ CSS variable ไม่ได้ จึงอ่านค่า token ตอนเปิดแผนที่ */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim()
const readColors = () => ({ ground: token('ground'), lavender: token('lavender'), surface: token('surface'), plum: token('plum'), route: token('route'), lowRoute: token('low-route'), control: token('control') })
/** ตัว build ย้ายไฟล์ของไลบรารี ค่าเริ่มต้นจึงหา worker ไม่เจอ */
const WORKER_URL = new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href
const DRAW_MS = 800
const DRIVE_MS = 1500
const ZOOM_MS = 400
/** แผงทับแผนที่ด้านล่าง 24px */
const PADDING = { top: 36, left: 36, right: 36, bottom: 52 }

export type TripMapProps = {
  styleUrl: string
  ends: readonly { name: string; at: LngLat }[]
  track: Track | null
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
  onPick: (at: LngLat) => void
  onOpenStop: (number: number) => void
  onFail: () => void
}

const lines = (parts: LngLat[][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: parts.map((l) => l.map((p) => [...p])) } })

export function TripMap({ styleUrl, ends, track, parts, open, pins, dots, planning, routeKey, visible, picking, onPick, onOpenStop, onFail }: TripMapProps) {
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

  const focus = useMemo(() => {
    const shown = opened.length > 0 ? opened.flat() : track ? track.legs.flatMap((l) => l.line) : ends.map((e) => e.at)
    return boundsOf(shown) ?? THAILAND
  }, [opened, track, ends])
  const focusKey = `${focus.join()} ${visible}`
  const fitted = useRef('')
  useEffect(() => {
    if (!ready || !visible || fitted.current === focusKey) return
    fitted.current = focusKey
    // เปิดจากที่ถูกบังอยู่ ขนาดเพิ่งเปลี่ยน
    map.current?.resize()
    map.current?.fitBounds(focus, { padding: PADDING, maxZoom: 12, duration: reduced ? 0 : ZOOM_MS })
  }, [ready, visible, focus, focusKey, reduced])

  const car = planning && track && progress < 1 ? pointAtKm(track, shownKm) : null
  return (
    <MapView
      ref={map}
      mapStyle={styleUrl}
      workerUrl={WORKER_URL}
      initialViewState={{ bounds: THAILAND, fitBoundsOptions: { padding: 12 } }}
      attributionControl={false}
      dragRotate={false}
      touchPitch={false}
      cursor={picking ? 'crosshair' : 'grab'}
      onStyleData={({ target }) => {
        if (ready) return
        target.touchZoomRotate.disableRotation()
        if (target.getLayer('background')) target.setPaintProperty('background', 'background-color', color.ground)
        if (target.getLayer('water')) target.setPaintProperty('water', 'fill-color', color.lavender)
        setReady(true)
      }}
      onLoad={() => setLoaded(true)}
      // ภาพบางแผ่นหรือ error หลังโหลดแล้ว แผนที่ยังใช้ได้
      onError={(e) => {
        if (!loaded && !('sourceId' in e)) onFail()
      }}
      onClick={(e) => {
        if (picking) onPick([e.lngLat.lng, e.lngLat.lat])
      }}
    >
      <AttributionControl compact={false} position="bottom-left" />
      {/* ทุกชั้นต้องสร้างพร้อมกันแม้ยังว่าง เพราะชั้นที่สร้างทีหลังจะทับชั้นก่อน */}
      <Source id="after" type="geojson" data={drawn.after}>
        <Layer id="after" type="line" paint={{ 'line-color': color.control, 'line-width': 4, 'line-dasharray': [1.5, 1.5] }} />
      </Source>
      <Source id="casing" type="geojson" data={drawn.casing}>
        <Layer id="casing" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': color.surface, 'line-width': 9 }} />
      </Source>
      <Source id="route" type="geojson" data={drawn.route}>
        <Layer id="route" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': color.route, 'line-width': 4 }} />
      </Source>
      <Source id="low" type="geojson" data={drawn.low}>
        <Layer id="low" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': color.lowRoute, 'line-width': 5 }} />
      </Source>
      <Source id="open" type="geojson" data={lines(opened)}>
        <Layer id="open" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': color.plum, 'line-width': 6 }} />
      </Source>
      <Source id="dots" type="geojson" data={dotData}>
        <Layer id="dots" type="circle" paint={{ 'circle-radius': 3.5, 'circle-color': color.surface, 'circle-stroke-width': 1.5, 'circle-stroke-color': ['case', ['get', 'verified'], color.plum, color.control] }} />
      </Source>
      {ends.map(({ name, at }) => (
        <Marker key={`${name} ${at.join()}`} longitude={at[0]} latitude={at[1]} anchor="center" style={{ pointerEvents: 'none' }}>
          <span className="relative block size-4 rounded-full border-[3px] border-ink bg-surface">
            <span className="absolute top-1/2 left-5 w-max max-w-40 -translate-y-1/2 rounded-md bg-surface px-1.5 text-note text-ink">{name}</span>
          </span>
        </Marker>
      ))}
      {pins
        .filter((p) => p.km <= shownKm)
        .map(({ key, at, verified, numbers }) => (
          <Marker key={key} longitude={at[0]} latitude={at[1]} anchor="center">
            <button type="button" onClick={() => onOpenStop(numbers[0] ?? 1)} aria-label={`จุดแวะที่ ${numbers.join(' และ ')}`} className="pin grid size-11 place-items-center">
              <span className={`grid h-7 min-w-7 place-items-center rounded-full px-1 text-note font-medium ${verified ? 'bg-plum text-surface' : 'border-2 border-dashed border-plum bg-surface text-plum'}`}>{numbers.join(', ')}</span>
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
    </MapView>
  )
}

export default TripMap
