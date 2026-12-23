import { ArrowUpDown, Car, ChevronRight } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { readStored, writeStored } from '../../../shared/browser/storage.ts'
import { createTrack } from '../../../shared/geo/track.ts'
import type { LngLat } from '../../../shared/geo/distance.ts'
import { ErrorBoundary } from '../../../shared/ui/error-boundary.tsx'
import { useOverlay } from '../../../shared/ui/use-overlay.ts'
import type { Place } from '../../places/domain/schema.ts'
import { exactPlaces, type PlaceIndex } from '../../places/domain/search.ts'
import { PlaceSearch, type SearchElsewhere } from '../../places/ui/place-search.tsx'
import { labelRoutes, similarRoute, type Town } from '../../routing/domain/label.ts'
import type { FindRoutes, RouteOption } from '../../routing/domain/route.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { stationName } from '../../stations/ui/labels.ts'
import type { OperatorApp } from '../../stations/ui/station-links.tsx'
import { carSettingsSchema, type CarSettings } from '../application/car-settings.ts'
import { placeStop, removeStop, replanRest, setChargeTo } from '../application/plan-edit.ts'
import { routeParts, stationDots, stopPins } from '../application/map-view.ts'
import { answerOf, segmentsOf, type Segment } from '../application/plan-view.ts'
import { emptyTripForm, isSamePlace, tripFormReducer, tripFormSchema } from '../application/trip-form.ts'
import type { OnRoute } from '../domain/along.ts'
import { shownPercent } from '../domain/battery.ts'
import { createTrip, evaluate, type Evaluation, type Stop, type Trip } from '../domain/trip.ts'
import type { Vehicle } from '../domain/vehicle.ts'
import { AboutSheet } from './about-sheet.tsx'
import { CarSheet } from './car-sheet.tsx'
import { ChangeSheet } from './change-sheet.tsx'
import { PlanScreen } from './plan-screen.tsx'
import { StopSheet } from './stop-sheet.tsx'
import { answerText, Credits, LookupFailed, RouteNotices, UnverifiedNotice } from './trip-answer.tsx'
import { PlaceField, RoundTripSwitch, RouteChoice, StartPercentSlider } from './trip-fields.tsx'
import { UndoToast } from './undo-toast.tsx'
import { usePlan } from './use-plan.ts'
import { useRoutes } from './use-routes.ts'

const TripMap = lazy(() => import('./trip-map.tsx'))

export type Places = { index: PlaceIndex; towns: Town[]; areaOf: (at: LngLat) => string }

type Props = {
  findRoutes: FindRoutes
  searchElsewhere: SearchElsewhere
  loadPlaces: () => Promise<Places>
  stations: readonly MapStation[]
  vehicles: readonly Vehicle[]
  operatorApps: readonly OperatorApp[]
  mapStyleUrl: string
  /** null = ซ่อนปุ่มแจ้งข้อมูลผิด */
  reportUrl: string | null
}

type Overlay = { kind: 'from' | 'to' | 'car' | 'plan' | 'about' } | { kind: 'pick'; end: 'from' | 'to' } | { kind: 'change'; index: number } | { kind: 'station'; point: OnRoute }

const FORM_KEY = 'trip'
const CAR_KEY = 'car'
const session = () => window.sessionStorage
const local = () => window.localStorage
const EXAMPLES = ['เพชรบูรณ์', 'เชียงใหม่', 'นครราชสีมา']

export function TripScreen({ findRoutes, searchElsewhere, loadPlaces, stations, vehicles, operatorApps, mapStyleUrl, reportUrl }: Props) {
  const [form, dispatch] = useReducer(tripFormReducer, null, () => readStored(session, FORM_KEY, tripFormSchema) ?? emptyTripForm)
  const [car, setCar] = useState<CarSettings | null>(() => readStored(local, CAR_KEY, carSettingsSchema))
  const [towns, setTowns] = useState<readonly Town[]>([])
  const [attempt, setAttempt] = useState(0)
  const [now] = useState(() => new Date())
  const { stack, open, close, replace } = useOverlay<Overlay>()
  const top = stack.at(-1)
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
  const trip = useMemo(() => baseTrip && { ...baseTrip, startPercent }, [baseTrip, startPercent])
  const { stops, undoable, apply, undo, forgetUndo } = usePlan(trip, JSON.stringify([from?.at, to?.at, round, form.routeIndex, startPercent, car]))
  const view = useMemo(() => (trip && stops ? { trip, stops, answer: answerOf(trip, stops), evaluation: evaluate(trip, stops), segments: segmentsOf(trip, stops) } : null), [trip, stops])

  // หน้าแผนแทนหน้านี้ทั้งหน้า กลับมาแล้วต้องอยู่ตำแหน่งเลื่อนเดิม
  const planOpen = view !== null && stack.some((o) => o.kind === 'plan')
  const planButton = useRef<HTMLButtonElement>(null)
  const homeScroll = useRef<number | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [parkedAt, setParkedAt] = useState<number | null>(null)
  const [mapFailed, setMapFailed] = useState(false)
  useLayoutEffect(() => {
    if (planOpen) panel.current?.scrollTo(0, 0)
    else if (homeScroll.current !== null) {
      panel.current?.scrollTo(0, homeScroll.current)
      planButton.current?.focus({ preventScroll: true })
    }
  }, [planOpen])

  const pick = (end: 'from' | 'to') => (place: Place) => {
    dispatch({ type: 'place', end, place })
    close()
  }
  /** chosen = จุดที่ผู้ใช้เพิ่งเลือก */
  function edit(next: readonly Stop[], message: string, tag: string, chosen: OnRoute | null) {
    const index = next.findIndex((s) => s.point === chosen)
    setParkedAt(index === -1 ? null : index)
    apply(next, message, tag)
  }
  const failMap = useCallback(() => setMapFailed(true), [])
  /** ปิดแผ่นค้นหาแล้วค่อยเข้าโหมดเลือก เพื่อให้ back ครั้งเดียวยกเลิกได้ */
  const pickOnMap = (end: 'from' | 'to') => () => replace({ kind: 'pick', end })
  async function pickExample(name: string) {
    const { index } = await loadPlaces()
    const place = exactPlaces(index, `${name} ตัวเมือง${name}`)[0]
    if (place) dispatch({ type: 'place', end: 'to', place })
  }

  /** ชื่อจากอำเภอใกล้สุด โหลดรายชื่อไม่ได้ก็ยังใช้พิกัดได้ */
  async function pickAt(end: 'from' | 'to', at: LngLat) {
    close()
    const detail = await loadPlaces().then(
      (places) => places.areaOf(at),
      () => '',
    )
    dispatch({ type: 'place', end, place: { name: 'จุดที่เลือกบนแผนที่', detail, at } })
  }

  const track = useMemo(() => legs && createTrack(legs.map((l) => l.geometry)), [legs])
  const mapParts = useMemo(() => {
    if (!track) return []
    if (!view) return [{ kind: 'route' as const, fromKm: 0, toKm: track.totalKm }]
    // หน้าแรกแสดงว่าแบตที่ออกไปได้ถึงไหนก่อนชาร์จ หน้าแผนแสดงตามจุดแวะ
    return planOpen ? routeParts(view.trip, view.stops, view.answer.kind === 'stuck') : routeParts(view.trip, [], false)
  }, [track, view, planOpen])
  const pins = useMemo(() => (planOpen ? stopPins(view.stops) : []), [planOpen, view])
  const dots = useMemo(() => (planOpen ? stationDots(view.trip, view.stops) : []), [planOpen, view])
  const openLeg = planOpen && expanded !== null && expanded <= view.stops.length ? { fromKm: view.stops[expanded - 1]?.point.km ?? 0, toKm: view.stops[expanded]?.point.km ?? view.trip.totalKm } : null
  const ends = useMemo(() => [from, to].filter((p) => p !== null), [from, to])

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
  const names = { from: from?.name ?? '', to: to?.name ?? '', end: (round ? from : to)?.name ?? '' }
  const text = view && answerText(view.answer, names.end, view.trip.reservePercent)
  const routeChoice = options && twoRoutes && (
    <RouteChoice options={options.map((r, i) => ({ label: labels[i] ?? '', km: r.distanceKm }))} selected={options.findIndex((r) => r === go)} onSelect={(routeIndex) => dispatch({ type: 'route', routeIndex })} />
  )
  const notices = legs && <RouteNotices routes={legs} offRoad={offRoad} />

  return (
    <div className="shell">
      <div ref={panel} className="shell-panel">
        {mapFailed && <p className="bg-low-tint px-5 py-3 text-low">เปิดแผนที่ไม่ได้ แผนยังใช้ได้ตามปกติ</p>}
        <main hidden={planOpen} className="mx-auto max-w-[37.5rem] px-4 pt-6 pb-8 min-[360px]:px-5">
          <h1 className="text-title font-light">จะไปไหน</h1>
          {top?.kind === 'pick' && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-control bg-lavender p-4 text-plum-deep">
              <output>{`แตะแผนที่เพื่อเลือก${top.end === 'from' ? 'ต้นทาง' : 'ปลายทาง'}`}</output>
              <button type="button" onClick={close} className="min-h-11 rounded-control px-3 underline">
                ยกเลิก
              </button>
            </div>
          )}
          <div className="relative mt-5 grid gap-2">
            <PlaceField end="from" place={from} onOpen={() => open({ kind: 'from' })} />
            <PlaceField end="to" place={to} onOpen={() => open({ kind: 'to' })} />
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
            <button type="button" onClick={() => open({ kind: 'car' })} className="flex min-h-13 w-full items-center gap-3 py-2 text-left">
              <Car aria-hidden size={20} className="shrink-0 text-plum" />
              <span className="flex-1">{car?.name ?? 'เลือกรถเพื่อคำนวณแบต'}</span>
              <ChevronRight aria-hidden size={20} className="shrink-0 text-muted" />
            </button>
          </div>

          <section aria-label="ผลของเส้นทาง" className="mt-6 grid gap-4">
            {samePlace && <p className="text-low">ต้นทางกับปลายทางเป็นที่เดียวกัน</p>}
            {missing && (
              <button type="button" onClick={() => open({ kind: missing })} className="button-main min-h-13 rounded-control px-4 text-name">
                {missing === 'from' ? 'เลือกต้นทาง' : 'เลือกปลายทาง'}
              </button>
            )}
            {loading && <output className="text-muted">กำลังหาเส้นทาง</output>}
            {broken?.status === 'failed' && <LookupFailed failure={broken.failure} onRetry={() => setAttempt(attempt + 1)} />}
            {(broken?.status === 'no-route' || broken?.status === 'too-far-from-road') && (
              <p role="alert" className="text-low">{`ไม่มีเส้นทางขับรถ${broken === outbound ? `ไป${names.to}` : `กลับ${names.from}`}`}</p>
            )}
            {routeChoice}
            {legs && (
              <>
                {notices}
                <output className="block">
                  <span className="block text-muted">{`${totalKm(legs)} กม.`}</span>
                  {text && (
                    <>
                      <span className={`block text-title font-light ${text.tone}`}>{text.title}</span>
                      <span className="block">{text.note}</span>
                    </>
                  )}
                </output>
                {view && (
                  <button
                    ref={planButton}
                    type="button"
                    onClick={() => {
                      homeScroll.current = panel.current?.scrollTop ?? 0
                      setExpanded(null)
                      setParkedAt(null)
                      open({ kind: 'plan' })
                    }}
                    className="button-main min-h-13 rounded-control px-4 text-name"
                  >
                    ดูแผนชาร์จ
                  </button>
                )}
                <Credits battery={view !== null} />
              </>
            )}
          </section>
        </main>

        {planOpen && legs && text && (
          <PlanScreen
            trip={view.trip}
            answer={view.answer}
            text={text}
            title={`${names.from} ไป ${names.to}${round ? ' แล้วกลับ' : ''} ${totalKm(legs)} กม.`}
            names={names}
            evaluation={view.evaluation}
            segments={view.segments}
            expanded={expanded}
            onExpand={setExpanded}
            parkedAt={parkedAt}
            notices={
              <>
                <UnverifiedNotice stops={view.stops} />
                {notices}
              </>
            }
            routeChoice={routeChoice}
            onBack={close}
            onReplan={() => edit(replanRest(view.trip, view.stops).stops, 'จัดจุดแวะที่เหลือแล้ว', 'replan', null)}
            onChange={(index) => open({ kind: 'change', index })}
            onOpen={(point) => open({ kind: 'station', point })}
            onAdd={(point) => edit(placeStop(view.trip, view.stops, null, point), `เพิ่ม ${stationName(point.station)} และจัดจุดหลังจากนี้ใหม่`, 'add', point)}
          />
        )}
        {planOpen && undoable && top?.kind === 'plan' && <UndoToast key={`${undoable.message} ${JSON.stringify(stops?.map((s) => [s.point.station.key, s.chargeTo]))}`} message={undoable.message} onUndo={() => {
          setParkedAt(null)
          undo()
        }} onExpire={forgetUndo} />}

        {(top?.kind === 'from' || top?.kind === 'to') && (
          <PlaceSearch key={top.kind} title={top.kind === 'from' ? 'ออกจากที่ไหน' : 'จะไปที่ไหน'} loadIndex={loadIndex} searchElsewhere={searchElsewhere} onPick={pick(top.kind)} onPickOnMap={mapFailed ? null : pickOnMap(top.kind)} onClose={close} />
        )}
        {stack.some((o) => o.kind === 'car') && (
          <CarSheet
            car={car}
            vehicles={vehicles}
            onClose={close}
            onAbout={() => open({ kind: 'about' })}
            onSave={(saved) => {
              setCar(saved)
              writeStored(local, CAR_KEY, saved)
              close()
            }}
          />
        )}
        {top?.kind === 'about' && <AboutSheet reportUrl={reportUrl} onClose={close} />}
        {top?.kind === 'change' && view && (
          <ChangeSheet
            trip={view.trip}
            stops={view.stops}
            index={top.index}
            onClose={close}
            onPick={(point) => {
              edit(placeStop(view.trip, view.stops, top.index, point), `เปลี่ยนเป็น ${stationName(point.station)} และจัดจุดหลังจากนี้ใหม่`, 'change', point)
              close()
            }}
          />
        )}
        {top?.kind === 'station' && view && (
          <OpenedStation
            view={view}
            point={top.point}
            maxDcKw={car?.maxDcKw ?? null}
            apps={operatorApps}
            onClose={close}
            onEdit={(next, message, tag, done) => {
              edit(next, message, tag, tag === 'add' ? top.point : null)
              if (done) close()
            }}
          />
        )}
      </div>
      {!mapFailed && (
        <div className="shell-map">
          <ErrorBoundary onError={failMap}>
            <Suspense>
              <TripMap
                styleUrl={mapStyleUrl}
                ends={ends}
                track={track}
                parts={mapParts}
                open={openLeg}
                pins={pins}
                dots={dots}
                planning={planOpen}
                routeKey={go ? `${from?.at.join()} ${to?.at.join()} ${form.routeIndex} ${legs?.length ?? 0}` : ''}
                picking={top?.kind === 'pick'}
                onPick={(at) => top?.kind === 'pick' && void pickAt(top.end, at)}
                onOpenStop={(number) => {
                  const stop = view?.stops[number - 1]
                  if (stop) open({ kind: 'station', point: stop.point })
                }}
                onFail={failMap}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}
    </div>
  )
}

const totalKm = (legs: readonly RouteOption[]) => legs.reduce((sum, l) => sum + l.distanceKm, 0).toFixed(0)

type OpenedStationProps = {
  view: { trip: Trip; stops: Stop[]; evaluation: Evaluation; segments: Segment[] }
  point: OnRoute
  maxDcKw: number | null
  apps: readonly OperatorApp[]
  onEdit: (stops: Stop[], message: string, tag: string, done: boolean) => void
  onClose: () => void
}

/** รายละเอียดจุดชาร์จ ทั้งจุดที่แวะอยู่และจุดระหว่างทาง */
function OpenedStation({ view: { trip, stops, evaluation, segments }, point, maxDcKw, apps, onEdit, onClose }: OpenedStationProps) {
  const index = stops.findIndex((s) => s.point === point)
  const stop = evaluation.stops[index]
  const passing = segments.flatMap((s) => s.points).find((p) => p.point === point)
  const name = stationName(point.station)
  return (
    <StopSheet
      trip={trip}
      point={point}
      arrive={(stop ?? passing)?.arrive ?? null}
      chargeTo={stops[index]?.chargeTo ?? null}
      maxDcKw={maxDcKw}
      apps={apps}
      onClose={onClose}
      onChargeTo={(percent) => onEdit(setChargeTo(stops, index, percent), `ชาร์จที่ ${name} ถึง ${shownPercent(percent)}%`, `charge ${point.station.key} ${point.leg}`, false)}
      onAdd={() => onEdit(placeStop(trip, stops, null, point), `เพิ่ม ${name} และจัดจุดหลังจากนี้ใหม่`, 'add', true)}
      onRemove={() => onEdit(removeStop(stops, index), `เอา ${name} ออกแล้ว`, 'remove', true)}
    />
  )
}
