import 'maplibre-gl/dist/maplibre-gl.css'
import { AttributionControl, Map as MapView, type MapRef } from '@vis.gl/react-maplibre'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { LngLat } from '../../../shared/geo/distance.ts'
import { boundsOf } from '../../../shared/geo/track.ts'
import type { RouteView } from '../application/route-compare.ts'
import { paintBase, readColors, THAILAND, WORKER_URL } from './map-base.ts'
import { EndMarker, ROUTE_HIT_LAYER, RouteDots, RouteLabels, RouteLines } from './route-layers.tsx'

const PADDING = { top: 28, left: 44, right: 44, bottom: 40 }

type Props = {
  styleUrl: string
  routes: readonly RouteView[]
  selected: number
  ends: readonly { name: string; at: LngLat }[]
  onSelect: (index: number) => void
  onFail: () => void
}

/** แผนที่เล็กในหน้าวางแผน ลากหรือซูมไม่ได้ เพื่อให้เลื่อนหน้าผ่านได้ไม่ติด */
export default function RouteMap({ styleUrl, routes, selected, ends, onSelect, onFail }: Props) {
  const map = useRef<MapRef>(null)
  const [color] = useState(readColors)
  const [ready, setReady] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const bounds = useMemo(() => boundsOf(routes.flatMap((r) => r.route.geometry)) ?? THAILAND, [routes])
  /** เปลี่ยนเมื่อแผนที่ขยับเสร็จ ให้ป้ายคิดที่วางใหม่ */
  const [place, setPlace] = useState<((at: LngLat) => { x: number; width: number }) | null>(null)
  function measure() {
    const current = map.current
    if (current) setPlace(() => (at: LngLat) => ({ x: current.project([...at]).x, width: current.getContainer().clientWidth }))
  }
  useEffect(() => {
    if (ready) map.current?.fitBounds(bounds, { padding: PADDING, duration: 0 })
  }, [ready, bounds])
  return (
    <MapView
      ref={map}
      mapStyle={styleUrl}
      workerUrl={WORKER_URL}
      initialViewState={{ bounds, fitBoundsOptions: { padding: PADDING } }}
      attributionControl={false}
      scrollZoom={false}
      boxZoom={false}
      dragRotate={false}
      dragPan={false}
      keyboard={false}
      doubleClickZoom={false}
      touchZoomRotate={false}
      touchPitch={false}
      cursor="default"
      interactiveLayerIds={[ROUTE_HIT_LAYER]}
      onStyleData={({ target }) => {
        if (ready) return
        paintBase(target, color)
        setReady(true)
        measure()
      }}
      onMoveEnd={measure}
      onLoad={() => setLoaded(true)}
      onError={(e) => {
        if (!loaded && !('sourceId' in e)) onFail()
      }}
      onClick={(e) => {
        const index: unknown = e.features?.[0]?.properties['index']
        if (typeof index === 'number') onSelect(index)
      }}
    >
      <AttributionControl compact={false} position="bottom-left" />
      <RouteLines routes={routes} selected={selected} color={color} />
      <RouteDots routes={routes} selected={selected} color={color} />
      {ends.map((end) => (
        <EndMarker key={`${end.name} ${end.at.join()}`} {...end} />
      ))}
      <RouteLabels routes={routes} selected={selected} place={place} onSelect={onSelect} />
    </MapView>
  )
}
