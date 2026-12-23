import { ArrowUpDown, Car, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { readStored, writeStored } from '../../../shared/browser/storage.ts'
import { useOverlay } from '../../../shared/ui/use-overlay.ts'
import type { Place } from '../../places/domain/schema.ts'
import { exactPlaces, type PlaceIndex } from '../../places/domain/search.ts'
import { PlaceSearch, type SearchElsewhere } from '../../places/ui/place-search.tsx'
import { labelRoutes, similarRoute, type Town } from '../../routing/domain/label.ts'
import type { FindRoutes } from '../../routing/domain/route.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { carSettingsSchema, type CarSettings } from '../application/car-settings.ts'
import { planTrip } from '../application/plan-trip.ts'
import { emptyTripForm, isSamePlace, tripFormReducer, tripFormSchema } from '../application/trip-form.ts'
import { createTrip } from '../domain/trip.ts'
import type { Vehicle } from '../domain/vehicle.ts'
import { CarSheet } from './car-sheet.tsx'
import { LookupFailed, RouteNotices, TripAnswer } from './trip-answer.tsx'
import { PlaceField, RoundTripSwitch, RouteChoice, StartPercentSlider } from './trip-fields.tsx'
import { useRoutes } from './use-routes.ts'

export type Places = { index: PlaceIndex; towns: Town[] }

type Props = {
  findRoutes: FindRoutes
  searchElsewhere: SearchElsewhere
  loadPlaces: () => Promise<Places>
  stations: readonly MapStation[]
  vehicles: readonly Vehicle[]
}

const FORM_KEY = 'trip'
const CAR_KEY = 'car'
const session = () => window.sessionStorage
const local = () => window.localStorage
const EXAMPLES = ['เพชรบูรณ์', 'เชียงใหม่', 'นครราชสีมา']

export function TripScreen({ findRoutes, searchElsewhere, loadPlaces, stations, vehicles }: Props) {
  const [form, dispatch] = useReducer(tripFormReducer, null, () => readStored(session, FORM_KEY, tripFormSchema) ?? emptyTripForm)
  const [car, setCar] = useState<CarSettings | null>(() => readStored(local, CAR_KEY, carSettingsSchema))
  const [towns, setTowns] = useState<readonly Town[]>([])
  const [attempt, setAttempt] = useState(0)
  const [now] = useState(() => new Date())
  const { top, open, close } = useOverlay<'from' | 'to' | 'car'>()
  const loadIndex = useCallback(async () => (await loadPlaces()).index, [loadPlaces])

  useEffect(() => writeStored(session, FORM_KEY, form), [form])

  const { from, to, round, startPercent } = form
  const samePlace = from !== null && to !== null && isSamePlace(from, to)
  const outbound = useRoutes(findRoutes, samePlace ? null : from, to, attempt)
  const options = outbound.status === 'ok' ? outbound.routes : null
  const go = options?.[form.routeIndex] ?? options?.[0] ?? null
  // ขากลับหาแยกหลังได้ขาไป เพราะกลับเส้นเดิมจะผิดฝั่งถนนและทางวันเวย์
  const inbound = useRoutes(findRoutes, round && go ? to : null, from, attempt)
  const back = useMemo(() => (go && inbound.status === 'ok' ? (similarRoute(inbound.routes, go) ?? null) : null), [go, inbound])

  const twoRoutes = options !== null && options.length > 1
  useEffect(() => {
    if (!twoRoutes) return undefined
    let left = false
    // โหลดไม่ได้ก็ใช้ชื่อสำรองของ labelRoutes
    loadPlaces().then(
      (places) => !left && setTowns(places.towns),
      () => undefined,
    )
    return () => {
      left = true
    }
  }, [twoRoutes, loadPlaces])
  const labels = useMemo(() => (options ? labelRoutes(options, towns) : []), [options, towns])

  const legs = useMemo(() => (go && !round ? [go] : go && back ? [go, back] : null), [go, back, round])
  // แยกจากการลากแบต เพราะหาจุดตามเส้นทางช้ากว่าจัดแผนมาก
  const baseTrip = useMemo(
    () => (legs && car ? createTrip(legs, stations, { startPercent: 0, reservePercent: car.reservePercent, dcConnector: car.dcConnector, kmPerPercent: car.kmPerPercent, now }) : null),
    [legs, stations, car, now],
  )
  const tripPlan = useMemo(() => (baseTrip ? planTrip({ ...baseTrip, startPercent }) : null), [baseTrip, startPercent])

  const pick = (end: 'from' | 'to') => (place: Place) => {
    dispatch({ type: 'place', end, place })
    close()
  }
  async function pickExample(name: string) {
    const { index } = await loadPlaces()
    const place = exactPlaces(index, `${name} ตัวเมือง${name}`)[0]
    if (place) dispatch({ type: 'place', end: 'to', place })
  }

  const loading = outbound.status === 'loading' || inbound.status === 'loading'
  const broken = [outbound, inbound].find((l) => l.status !== 'ok' && l.status !== 'idle' && l.status !== 'loading')
  const missing = from === null ? 'from' : to === null ? 'to' : null
  const offRoad =
    outbound.status === 'ok' && from && to
      ? [
          { name: from.name, km: outbound.snapKm.from },
          { name: to.name, km: outbound.snapKm.to },
        ]
      : []

  return (
    <main className="mx-auto min-h-dvh max-w-[37.5rem] bg-surface px-4 pt-6 pb-8 min-[360px]:px-5">
      <h1 className="text-title font-light">จะไปไหน</h1>
      <div className="relative mt-5 grid gap-2">
        <PlaceField end="from" place={from} onOpen={() => open('from')} />
        <PlaceField end="to" place={to} onOpen={() => open('to')} />
        <button
          type="button"
          aria-label="สลับต้นทางกับปลายทาง"
          disabled={from === null && to === null}
          onClick={() => dispatch({ type: 'swap' })}
          className="button-soft absolute top-1/2 right-3 grid size-11 -translate-y-1/2 place-items-center rounded-full disabled:opacity-50"
        >
          <ArrowUpDown aria-hidden size={18} />
        </button>
      </div>
      {to === null && (
        <ul aria-label="ตัวอย่างปลายทาง" className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((name) => (
            <li key={name}>
              <button type="button" onClick={() => void pickExample(name)} className="button-soft min-h-11 rounded-chip px-4">
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6">
        <StartPercentSlider value={startPercent} onChange={(value) => dispatch({ type: 'startPercent', startPercent: value })} />
      </div>
      <div className="mt-2 divide-y divide-line">
        <RoundTripSwitch checked={round} onChange={(checked) => dispatch({ type: 'round', round: checked })} />
        <button type="button" onClick={() => open('car')} className="flex min-h-13 w-full items-center gap-3 py-2 text-left">
          <Car aria-hidden size={20} className="shrink-0 text-plum" />
          <span className="flex-1">{car?.name ?? 'เลือกรถเพื่อคำนวณแบต'}</span>
          <ChevronRight aria-hidden size={20} className="shrink-0 text-muted" />
        </button>
      </div>

      <section aria-label="ผลของเส้นทาง" className="mt-6 grid gap-4">
        {samePlace && <p className="text-low">ต้นทางกับปลายทางเป็นที่เดียวกัน</p>}
        {missing && (
          <button type="button" onClick={() => open(missing)} className="button-main min-h-13 rounded-control px-4 text-name">
            {missing === 'from' ? 'เลือกต้นทาง' : 'เลือกปลายทาง'}
          </button>
        )}
        {loading && <output className="text-muted">กำลังหาเส้นทาง</output>}
        {broken?.status === 'failed' && <LookupFailed failure={broken.failure} onRetry={() => setAttempt(attempt + 1)} />}
        {(broken?.status === 'no-route' || broken?.status === 'too-far-from-road') && (
          <p role="alert" className="text-low">{`ไม่มีเส้นทางขับรถ${broken === outbound ? `ไป${to?.name ?? ''}` : `กลับ${from?.name ?? ''}`}`}</p>
        )}
        {options && twoRoutes && (
          <RouteChoice options={options.map((r, i) => ({ label: labels[i] ?? '', km: r.distanceKm }))} selected={options.findIndex((r) => r === go)} onSelect={(routeIndex) => dispatch({ type: 'route', routeIndex })} />
        )}
        {legs && (
          <>
            <RouteNotices routes={legs} offRoad={offRoad} />
            <TripAnswer km={legs.reduce((sum, l) => sum + l.distanceKm, 0)} tripPlan={tripPlan} />
          </>
        )}
      </section>

      {(top === 'from' || top === 'to') && <PlaceSearch key={top} title={top === 'from' ? 'ออกจากที่ไหน' : 'จะไปที่ไหน'} loadIndex={loadIndex} searchElsewhere={searchElsewhere} onPick={pick(top)} onClose={close} />}
      {top === 'car' && (
        <CarSheet
          car={car}
          vehicles={vehicles}
          onClose={close}
          onSave={(saved) => {
            setCar(saved)
            writeStored(local, CAR_KEY, saved)
            close()
          }}
        />
      )}
    </main>
  )
}
