import { lazy, Suspense, useState, type ReactNode } from 'react'
import type { LngLat } from '../../../shared/geo/distance.ts'
import { ErrorBoundary } from '../../../shared/ui/error-boundary.tsx'
import { Fold } from '../../../shared/ui/fold.tsx'
import type { RouteCharging, RouteView } from '../application/route-compare.ts'

const RouteMap = lazy(() => import('./route-map.tsx'))

type Props = {
  routes: readonly RouteView[]
  selected: number
  ends: readonly { name: string; at: LngLat }[]
  /** null = จอกว้าง เห็นเส้นทางบนแผนที่ใหญ่อยู่แล้ว */
  mapStyleUrl: string | null
  onSelect: (index: number) => void
}

/** เลือกเส้นทางจากแผนที่หรือการ์ด พร้อมเทียบจุดชาร์จของแต่ละเส้น */
export function RouteChoice({ routes, selected, ends, mapStyleUrl, onSelect }: Props) {
  const [mapFailed, setMapFailed] = useState(false)
  const unknown = routes.flatMap((r) => (r.charging ? [r.charging.unknown] : []))
  const only = routes.length === 1 ? routes[0] : undefined
  const map = mapStyleUrl !== null && !mapFailed && (
    <div className="route-map h-60 overflow-hidden rounded-[0.875rem] border-[1.5px] border-ink bg-ground">
      <ErrorBoundary onError={() => setMapFailed(true)}>
        <Suspense>
          <RouteMap styleUrl={mapStyleUrl} routes={routes} selected={selected} ends={ends} onSelect={onSelect} onFail={() => setMapFailed(true)} />
        </Suspense>
      </ErrorBoundary>
    </div>
  )
  const counted = <p className="mt-2 text-note text-muted">{unknown.length === 0 ? 'เลือกรถก่อน เราจึงนับจุดชาร์จที่ใช้ได้ของแต่ละเส้นให้' : `นับจุดที่ใช้กับรถคุณได้ ห่างทางไม่เกิน 5 กม.${Math.max(...unknown) > 0 ? ` ยังมีจุดที่ไม่รู้ชนิดหัวอีก ${unknown.join(' และ ')} จุด` : ''}`}</p>
  if (only) {
    return (
      <Fold lazy title={`${only.label} ${only.route.distanceKm.toFixed(0)} กม.${only.charging ? ` ${only.charging.stations} จุดชาร์จ` : ''}`}>
        {map}
        {only.charging && <RouteFacts charging={only.charging} other={null} />}
        {counted}
      </Fold>
    )
  }
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-lead font-semibold">ไปทางไหน</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))] gap-2.5">
        {routes.map((view, i) => (
          <label key={view.label} className="group cursor-pointer rounded-[0.875rem] border-[1.5px] border-line px-3 py-2 has-checked:border-sign has-checked:bg-sign has-checked:text-surface has-focus-visible:outline-4 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
            <input type="radio" name="route" checked={i === selected} onChange={() => onSelect(i)} className="sr-only" />
            <span className="block leading-snug font-semibold">{view.label}</span>
            <span className="block text-note">{`${view.route.distanceKm.toFixed(0)} กม.`}</span>
            {view.charging && <RouteFacts charging={view.charging} other={routes[1 - i]?.charging ?? null} />}
          </label>
        ))}
      </div>
      {counted}
      {map && (
        <Fold lazy title="ดูเส้นทางบนแผนที่">
          {map}
        </Fold>
      )}
    </fieldset>
  )
}

/** other = อีกเส้นที่เทียบด้วย */
function RouteFacts({ charging, other }: { charging: RouteCharging; other: RouteCharging | null }) {
  return (
    <span className="mt-1.5 block leading-snug">
      <Fact value={String(charging.stations)} unit="จุดชาร์จ" better={other !== null && charging.stations > other.stations && 'มากกว่า'} />
      <Fact value={`${charging.heads}${charging.moreHeads ? '+' : ''}`} unit="หัวชาร์จ" better={other !== null && charging.heads > other.heads && 'มากกว่า'} />
      <Fact value={charging.gapKm.toFixed(0)} unit="กม. ช่วงไกลสุดที่ไม่พบจุดที่รู้ว่าใช้กับรถนี้ได้" better={other !== null && Math.round(charging.gapKm) < Math.round(other.gapKm) && 'สั้นกว่า'} />
    </span>
  )
}

type FactProps = { value: string; unit: string; better: ReactNode }

const Fact = ({ value, unit, better }: FactProps) => (
  <span className="flex flex-wrap items-baseline gap-x-1.5 py-0.5 text-note">
    <span className="text-lead leading-tight font-bold">{value}</span>
    <span>{unit}</span>
    {better && <span className="rounded-md bg-ink px-1.5 font-semibold text-surface transition-colors group-has-checked:bg-surface group-has-checked:text-sign">{better}</span>}
  </span>
)
