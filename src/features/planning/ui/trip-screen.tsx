import { ArrowRight, ArrowUpDown, Info, LocateFixed } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { Locate, Located } from '../../../shared/browser/locate.ts'
import { readStored, writeStored } from '../../../shared/browser/storage.ts'
import { createTrack } from '../../../shared/geo/track.ts'
import type { LngLat } from '../../../shared/geo/distance.ts'
import { Caution } from '../../../shared/ui/caution.tsx'
import { ErrorBoundary } from '../../../shared/ui/error-boundary.tsx'
import { Hanging } from '../../../shared/ui/hanging.tsx'
import { useMedia } from '../../../shared/ui/use-media.ts'
import { useOverlay } from '../../../shared/ui/use-overlay.ts'
import { useSheen } from '../../../shared/ui/use-sheen.ts'
import type { Place } from '../../places/domain/schema.ts'
import { exactPlaces, type PlaceIndex } from '../../places/domain/search.ts'
import { PlaceSearch, type SearchElsewhere } from '../../places/ui/place-search.tsx'
import { labelRoutes, similarRoute, type Town } from '../../routing/domain/label.ts'
import type { FindRoutes, RouteOption } from '../../routing/domain/route.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { dateText, shortName } from '../../stations/ui/labels.ts'
import type { OperatorApp } from '../../stations/ui/station-links.tsx'
import { StationSheet } from '../../stations/ui/station-sheet.tsx'
import { carSettingsSchema, withModelSlope, type CarSettings } from '../application/car-settings.ts'
import { placeStop, removeStop, replanRest, setChargeTo, toRefs } from '../application/plan-edit.ts'
import { estimateNear, reachFrom, type FindNear, type Near } from '../application/near.ts'
import { activeFilters, brandChoices, filterStations, NO_NEAR_FILTER } from '../application/near-filter.ts'
import { lostStops, MAX_SAVED_PLANS, planId, refsOf, savedPlanOf, type SavedPlan } from '../application/saved-plan.ts'
import { routeParts, stationDots, stopPins } from '../application/map-view.ts'
import { answerOf, segmentsOf, type Segment } from '../application/plan-view.ts'
import type { FindClimbs } from '../application/route-climbs.ts'
import { compareRoutes, type RouteView } from '../application/route-compare.ts'
import { emptyTripForm, isGps, isSamePlace, startPercentSchema, signatureOf, storableForm, tripFormReducer, tripFormSchema } from '../application/trip-form.ts'
import type { OnRoute } from '../domain/along.ts'
import { autoPlan } from '../domain/auto-plan.ts'
import { DEFAULT_RESERVE_PERCENT, shownPercent } from '../domain/battery.ts'
import { createTrip, evaluate, type Evaluation, type Stop, type Trip } from '../domain/trip.ts'
import type { Vehicle } from '../domain/vehicle.ts'
import { AboutSheet } from './about-sheet.tsx'
import { CarPage } from './car-page.tsx'
import { ChangeSheet } from './change-sheet.tsx'
import { NavBar, type Tab } from './nav-bar.tsx'
import { NearChips, NearFilterSheet } from './near-filters.tsx'
import { NearPage } from './near-page.tsx'
import { NearStation } from './near-station.tsx'
import { OthersSheet } from './others-sheet.tsx'
import { PlanScreen } from './plan-screen.tsx'
import { ReplanSheet, type ReplanAsk } from './replan-sheet.tsx'
import { RouteChoice } from './route-choice.tsx'
import { KeepPlan, SavedList } from './saved-plans.tsx'
import { StopSheet } from './stop-sheet.tsx'
import { answerBoard, AnswerMark, answerText, ClimbNotice, Credits, LookupBusy, LookupFailed, RouteNotices, StaleNotice, UnverifiedNotice } from './trip-answer.tsx'
import { CarButton, PlaceField, RoundTripSwitch, StartPercentSlider } from './trip-fields.tsx'
import { UndoToast } from './undo-toast.tsx'
import { useClimbs } from './use-climbs.ts'
import { missBy, useHere } from './use-here.ts'
import { usePlan } from './use-plan.ts'
import { useRoutes } from './use-routes.ts'
import { useSavedPlans, type SavedPlanStore } from './use-saved-plans.ts'

const loadMap = () => lazy(() => import('./trip-map.tsx'))

export type Places = { index: PlaceIndex; towns: Town[]; areaOf: (at: LngLat) => string }

type Props = {
  savedPlans: SavedPlanStore
  /** เวลาที่เก็บรายชื่อจุดชาร์จซึ่งใช้อยู่แทนชุดล่าสุด */
  stationsKeptAt: string | null
  findRoutes: FindRoutes
  findClimbs: FindClimbs
  nearby: { findNear: FindNear; findRoutes: FindRoutes; findClimbs: FindClimbs }
  searchElsewhere: SearchElsewhere
  locate: Locate
  locationGranted: () => Promise<boolean>
  loadPlaces: () => Promise<Places>
  stations: readonly MapStation[]
  /** null = ได้รายชื่อล่าสุดแล้ว หรือกำลังโหลด */
  onRetryStations: (() => void) | null
  vehicles: readonly Vehicle[]
  operatorApps: readonly OperatorApp[]
  mapStyleUrl: string
  /** null = ซ่อนปุ่มแจ้งข้อมูลผิด */
  reportUrl: string | null
}

type PickEnd = 'from' | 'to' | 'near'
type PickOverlay = { kind: 'pick'; end: PickEnd } | { kind: 'pick'; end: 'replan'; ask: ReplanAsk }
/** อันล่างสุดเป็น trip หรือ car = เมนูนั้น นอกนั้นคือใกล้ฉันซึ่งเป็นหน้าแรก */
type Overlay = { kind: 'trip' | 'car' | 'near-list' | 'near-filter' | 'near-place' | 'from' | 'to' | 'plan' | 'map' | 'about' | 'replan' } | { kind: 'near-station'; near: Near } | { kind: 'info'; station: MapStation } | PickOverlay | { kind: 'change'; index: number } | { kind: 'others'; index: number } | { kind: 'station'; point: OnRoute }

const FORM_KEY = 'trip'
const CAR_KEY = 'car'
const NOW_KEY = 'now'
const session = () => window.sessionStorage
const local = () => window.localStorage
/** ตรงกับ .shell ใน globals.css */
const WIDE = '(min-width: 1024px)'
const NEXT_LABELS = { from: 'เลือกต้นทาง', to: 'เลือกปลายทาง', car: 'เลือกรถเพื่อดูจุดชาร์จ', plan: 'ดูจุดแวะชาร์จ' }
const PICK_NAMES = { from: 'ต้นทาง', to: 'ปลายทาง', near: 'จุดที่คุณอยู่', replan: 'จุดที่คุณอยู่' }
const EXAMPLES = ['เพชรบูรณ์', 'เชียงใหม่', 'นครราชสีมา']

export function TripScreen({ savedPlans, stationsKeptAt, findRoutes, findClimbs, nearby, searchElsewhere, locate, locationGranted, loadPlaces, stations, onRetryStations, vehicles, operatorApps, mapStyleUrl, reportUrl }: Props) {
  const [form, dispatch] = useReducer(tripFormReducer, null, () => readStored(session, FORM_KEY, tripFormSchema) ?? emptyTripForm)
  const [car, setCar] = useState<CarSettings | null>(() => {
    const saved = readStored(local, CAR_KEY, carSettingsSchema)
    return saved && withModelSlope(saved, vehicles)
  })
  const [towns, setTowns] = useState<readonly Town[]>([])
  const [attempt, setAttempt] = useState(0)
  const [now] = useState(() => new Date())
  const { stack, open, close, closeTo, replace, show } = useOverlay<Overlay>()
  const top = stack.at(-1)
  const [base] = stack
  const tab: Tab = base?.kind === 'trip' || base?.kind === 'car' ? base.kind : 'near'
  const [chosen, setChosen] = useState<number | null>(null)
  /** กลับมาเมนูวางแผนแล้วเห็นหน้าที่ดูค้างไว้ */
  const [tripStack, setTripStack] = useState<readonly Overlay[]>([{ kind: 'trip' }])
  /** เลือกรถเสร็จแล้วกลับไปเมนูไหน */
  const [beforeCar, setBeforeCar] = useState<Tab>('near')
  function goTab(next: Tab) {
    if (next === tab) {
      closeTo(tab === 'near' ? 0 : 1)
      return
    }
    if (tab === 'trip') setTripStack(stack.filter((o) => o.kind === 'trip' || o.kind === 'plan' || o.kind === 'map'))
    if (next === 'car') setBeforeCar(tab)
    // กลับมาแล้วอยู่การ์ดที่ดูค้างไว้ ไม่ใช่จุดที่แก้ล่าสุด
    setChosen(null)
    show(next === 'near' ? [] : next === 'car' ? [{ kind: 'car' }] : tripStack)
  }
  const loadIndex = useCallback(async () => (await loadPlaces()).index, [loadPlaces])

  useEffect(() => writeStored(session, FORM_KEY, storableForm(form)), [form])

  const { from, to, round, startPercent } = form
  /** แบตตอนนี้ในใกล้ฉัน แยกจากแบตตอนออกเดินทาง ไม่งั้นปรับแล้วจุดแวะที่เลือกเองหาย */
  const [nowPercent, setNowPercent] = useState(() => readStored(session, NOW_KEY, startPercentSchema) ?? startPercent)
  useEffect(() => writeStored(session, NOW_KEY, nowPercent), [nowPercent])
  /** ยังไม่ได้วางแผน ใช้เลขเดียวกันไปก่อน จะได้ไม่ต้องกรอกซ้ำ */
  function setNow(value: number) {
    setNowPercent(value)
    if (from === null || to === null) dispatch({ type: 'startPercent', startPercent: value })
  }
  const samePlace = from !== null && to !== null && isSamePlace(from, to)
  const outbound = useRoutes(findRoutes, samePlace ? null : from, to, attempt)
  const options = outbound.status === 'ok' ? outbound.routes : null
  const go = options?.[form.routeIndex] ?? options?.[0] ?? null
  // ขากลับหาแยกหลังได้ขาไป เพราะกลับเส้นเดิมจะผิดฝั่งถนนและทางวันเวย์
  const inbound = useRoutes(findRoutes, round && go ? to : null, from, attempt)
  const back = useMemo(() => (go && inbound.status === 'ok' ? (similarRoute(inbound.routes, go) ?? null) : null), [go, inbound])

  const found = options !== null
  const twoRoutes = found && options.length > 1
  useEffect(() => {
    if (!found) return undefined
    let left = false
    // โหลดไม่ได้ก็ใช้ชื่อสำรองของ labelRoutes
    loadPlaces().then(
      (places) => !left && setTowns(places.towns),
      () => undefined,
    )
    return () => {
      left = true
    }
  }, [found, loadPlaces])
  const labels = useMemo(() => (options ? labelRoutes(options, towns) : []), [options, towns])

  const views = useMemo(() => (options ? compareRoutes(options, labels, stations, car && { dcConnector: car.dcConnector, kmPerPercent: car.kmPerPercent, reservePercent: car.reservePercent, now }) : []), [options, labels, stations, car, now])
  const routeAt = options && go ? options.indexOf(go) : 0
  const chooseRoute = (routeIndex: number) => dispatch({ type: 'route', routeIndex })

  const legs = useMemo(() => (go && !round ? [go] : go && back ? [go, back] : null), [go, back, round])
  // แยกจากการลากแบต เพราะหาจุดตามเส้นทางช้ากว่าจัดแผนมาก
  const baseTrip = useMemo(
    () => (legs && car ? createTrip(legs, stations, { startPercent: 0, reservePercent: car.reservePercent, dcConnector: car.dcConnector, kmPerPercent: car.kmPerPercent, now }) : null),
    [legs, stations, car, now],
  )
  const rate = car?.climbPercentPer100m ?? null
  const rateBack = car?.descentPercentPer100m ?? 0
  const [climbAttempt, setClimbAttempt] = useState(0)
  const climbing = useClimbs(findClimbs, rate === null ? null : legs, climbAttempt)
  const climbs = climbing.status === 'ok' ? climbing.climbs : null
  const trip = useMemo(
    () => baseTrip && { ...baseTrip, startPercent, climb: climbs && rate !== null ? { parts: climbs, climbPercentPer100m: rate, descentPercentPer100m: rateBack } : null },
    [baseTrip, startPercent, climbs, rate, rateBack],
  )
  const signature = signatureOf(form, car)
  const { stops, edited, undoable, apply, restore, undo, forgetUndo } = usePlan(trip, signature, !isGps(from) && !isGps(to))
  const view = useMemo(() => (trip && stops ? { trip, stops, answer: answerOf(trip, stops), evaluation: evaluate(trip, stops), segments: segmentsOf(trip, stops) } : null), [trip, stops])

  const moved = useMemo(() => trip?.climb && stops && !edited && JSON.stringify(toRefs(autoPlan({ ...trip, climb: null }).stops)) !== JSON.stringify(toRefs(stops)), [trip, stops, edited])
  const climbState = climbing.status === 'ok' ? (moved ? 'moved' : null) : climbing.status === 'idle' ? 'no-rate' : climbing.status
  const climbM = climbs && climbs.reduce((sum, c) => sum + c.climbM, 0)

  const saved = useSavedPlans(savedPlans)
  /** แผนที่เปิดจากที่เก็บไว้ signature เปลี่ยน = แก้เป็นทริปอื่นแล้ว */
  const [opened, setOpened] = useState<{ signature: string; plan: SavedPlan } | null>(null)
  const lost = trip && !edited && opened?.signature === signature ? lostStops(trip, opened.plan.stops) : []
  function openSaved(plan: SavedPlan) {
    savedPlans.use(plan)
    const next = signatureOf(plan.form, car)
    dispatch({ type: 'open', form: plan.form })
    restore(next, refsOf(plan))
    setOpened({ signature: next, plan })
    // หาใหม่แม้เป็นทริปเดิมที่เพิ่งหาไม่ได้
    setAttempt(attempt + 1)
    setCard(0)
    setChosen(null)
    if (car) open({ kind: 'plan' })
  }
  const savedNow = (from && to && saved.plans.find((p) => p.id === planId({ from, to, round }))) ?? null
  const savedSame = savedNow !== null && stops !== null && savedNow.form.startPercent === startPercent && savedNow.form.routeIndex === form.routeIndex && JSON.stringify(refsOf(savedNow)) === JSON.stringify(toRefs(stops))
  async function makeSaved(): Promise<SavedPlan> {
    if (!from || !to || !legs || !stops || outbound.status !== 'ok') throw new Error('ยังไม่มีแผน')
    // ถามทีละขาเพื่อให้ กม. นับจากต้นขานั้น เส้นที่ถามไปแล้วไม่ถามเน็ตซ้ำ
    const legClimbs = await Promise.all(legs.map(async (leg) => (rate === null ? null : findClimbs([leg]).catch(() => null))))
    return savedPlanOf({ form: { ...form, from, to }, out: outbound, back: round && inbound.status === 'ok' ? inbound : null, legs, climbs: legClimbs, stops, now: new Date() })
  }

  // หน้าแผนแทนหน้านี้ทั้งหน้า กลับมาแล้วต้องอยู่ตำแหน่งเลื่อนเดิม
  const planOpen = view !== null && stack.some((o) => o.kind === 'plan')
  const planButton = useRef<HTMLButtonElement>(null)
  const homeScroll = useRef<number | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [card, setCard] = useState(0)
  useSheen(panel)

  // จอกว้างเห็นแผนที่ตลอด จอเล็กเห็นเมื่อเปิดดูหรือกำลังเลือกจุด โหลดเมื่อเห็นครั้งแรก
  const [mapFailed, setMapFailed] = useState(false)
  // lazy จำผลที่โหลดพลาดไว้ ลองใหม่ต้องสร้างใหม่
  const [TripMap, setTripMap] = useState(loadMap)
  const wide = useMedia(WIDE)
  const pickFor = top?.kind === 'pick' && !mapFailed ? top : null
  const picking = pickFor?.end ?? null
  /** จุดที่แตะไว้ รอกดยืนยัน */
  const [spot, setSpot] = useState<LngLat | null>(null)
  const listOpen = stack.some((o) => o.kind === 'near-list')
  const mapOpen = !mapFailed && (picking !== null || (tab === 'near' && !listOpen) || (planOpen && stack.some((o) => o.kind === 'map')))
  const mapVisible = wide || mapOpen
  const [mapUsed, setMapUsed] = useState(mapVisible)
  if (mapVisible && !mapUsed) setMapUsed(true)
  const mapOnly = mapOpen && !wide
  const mapLost = mapFailed && (top?.kind === 'map' || top?.kind === 'pick')
  useEffect(() => {
    if (mapLost) close()
  }, [mapLost, close])
  const listScroll = useRef(0)
  useLayoutEffect(() => {
    if (!mapOnly) panel.current?.scrollTo(0, listScroll.current)
  }, [mapOnly])
  useLayoutEffect(() => {
    listScroll.current = 0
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
  /** picked = จุดที่ผู้ใช้เพิ่งเลือก */
  function edit(next: readonly Stop[], message: string, tag: string, picked: OnRoute | null) {
    const index = next.findIndex((s) => s.point === picked)
    setChosen(index === -1 ? null : index)
    apply(next, message, tag)
  }
  const failMap = useCallback(() => setMapFailed(true), [])
  /** ปิดแผ่นค้นหาแล้วค่อยเข้าโหมดเลือก เพื่อให้ back ครั้งเดียวยกเลิกได้ */
  function startPick(target: PickOverlay) {
    setSpot(null)
    replace(target)
  }
  const pickOnMap = (end: PickEnd) => () => startPick({ kind: 'pick', end })
  const [exampleFailed, setExampleFailed] = useState(false)
  async function pickExample(name: string) {
    const place = await loadPlaces().then(
      ({ index }) => exactPlaces(index, `${name} ตัวเมือง${name}`)[0],
      () => undefined,
    )
    setExampleFailed(!place)
    if (place) dispatch({ type: 'place', end: 'to', place })
  }

  const { here, locating, find: findHere, pick: pickHere } = useHere(locate, locationGranted)
  const [nearFilter, setNearFilter] = useState(NO_NEAR_FILTER)
  const connector = car?.dcConnector ?? null
  const nearStations = useMemo(() => filterStations(stations, nearFilter, connector), [stations, nearFilter, connector])
  const dcStations = useMemo(() => filterStations(stations, NO_NEAR_FILTER, null), [stations])
  const showAc = nearFilter.heads.includes('ac')
  const brands = useMemo(() => brandChoices(showAc ? stations : dcStations), [showAc, stations, dcStations])
  const reach = useMemo(() => (here && car ? reachFrom(here.at, nearStations, car.dcConnector, { startPercent: nowPercent, reservePercent: car.reservePercent, kmPerPercent: car.kmPerPercent }) : null), [here, car, nearStations, nowPercent])
  const nearShown = nearFilter.reachable && reach ? reach.inside : nearStations
  const filterProps = { filter: nearFilter, connector, canReach: reach !== null, onChange: setNearFilter }
  const chips = <NearChips {...filterProps} onOpen={() => open({ kind: 'near-filter' })} />
  /** ชื่อจากอำเภอใกล้สุด โหลดรายชื่อไม่ได้ก็ยังใช้พิกัดได้ */
  const areaOf = (at: LngLat) =>
    loadPlaces().then(
      (places) => places.areaOf(at),
      () => '',
    )
  function replanFrom(place: Place, { startPercent: percent, back: backHome }: ReplanAsk) {
    setCard(0)
    setChosen(null)
    setNowPercent(percent)
    dispatch({ type: 'replan', here: place, startPercent: percent, back: backHome })
  }
  async function pickAt(target: PickOverlay, at: LngLat) {
    close()
    if (target.end === 'near') {
      pickHere({ name: 'จุดที่เลือกบนแผนที่', detail: '', at })
      return
    }
    const place = { name: 'จุดที่เลือกบนแผนที่', detail: await areaOf(at), at }
    if (target.end === 'replan') replanFrom(place, target.ask)
    else dispatch({ type: 'place', end: target.end, place })
  }
  const placeOf = async ({ at, accuracyM }: Located): Promise<Place> => ({ name: 'ตำแหน่งของฉัน', detail: `${await areaOf(at)} ${missBy(accuracyM)}`.trim(), at, accuracyM })
  async function startHere(located: Located) {
    close()
    dispatch({ type: 'place', end: 'from', place: await placeOf(located) })
  }

  const track = useMemo(() => legs && createTrack(legs.map((l) => l.geometry)), [legs])
  const mapParts = useMemo(() => {
    if (!track) return []
    if (!view) return [{ kind: 'route' as const, fromKm: 0, toKm: track.totalKm }]
    return routeParts(view.trip, view.stops, view.answer.kind === 'stuck' || view.answer.kind === 'charge-first' || view.answer.kind === 'charge-more')
  }, [track, view])
  const pins = useMemo(() => (planOpen ? stopPins(view.stops) : []), [planOpen, view])
  const dots = useMemo(() => (planOpen ? stationDots(view.trip, view.stops) : []), [planOpen, view])
  // จอเล็กเปิดแผนที่เพื่อดูทั้งทริป จอกว้างแผนที่ตามช่วงของการ์ดที่ดูอยู่
  const openLeg = planOpen && wide && card > 0 && card <= view.stops.length + 1 ? { fromKm: view.stops[card - 2]?.point.km ?? 0, toKm: view.stops[card - 1]?.point.km ?? view.trip.totalKm } : null
  const pickNear = picking === null ? null : ((picking === 'near' ? (here ?? from) : picking === 'to' ? to : from)?.at ?? null)
  const ends = useMemo(() => [from, to].filter((p) => p !== null), [from, to])
  const nearEnds = useMemo(() => (here ? [here] : []), [here])
  const shownEnds = tab === 'near' ? nearEnds : ends
  const me = shownEnds.find(isGps) ?? null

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
  const notices = legs && (
    <>
      <RouteNotices routes={legs} offRoad={offRoad} />
      {view && climbState && <ClimbNotice state={climbState} onRetry={() => setClimbAttempt(climbAttempt + 1)} />}
    </>
  )
  const mapNotice = mapFailed && (
    <Caution>
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-[1_1_9rem]">เปิดแผนที่ไม่ได้ แผนยังใช้ได้ตามปกติ</p>
        <button
          type="button"
          onClick={() => {
            setTripMap(loadMap)
            setMapFailed(false)
          }}
          className="button-soft"
        >
          ลองใหม่
        </button>
      </div>
    </Caution>
  )

  const stationsNotice = onRetryStations && (
    <Caution>
      <div className="flex flex-wrap items-center gap-2">
        <p className={tab === 'near' ? 'w-full' : 'flex-[1_1_9rem]'}>{`${window.navigator.onLine ? 'โหลดจุดชาร์จล่าสุดไม่ได้' : 'ไม่มีเน็ต'} ใช้รายชื่อจุดชาร์จที่เก็บไว้ในเครื่องนี้${stationsKeptAt === null ? '' : `เมื่อ ${dateText(new Date(stationsKeptAt))}`}`}</p>
        {tab === 'near' && saved.plans.length > 0 && (
          <button type="button" onClick={() => goTab('trip')} className="button-soft">
            ดูแผนที่เก็บไว้
          </button>
        )}
        <button type="button" onClick={onRetryStations} className="button-soft">
          ลองใหม่
        </button>
      </div>
    </Caution>
  )

  const urgent = view?.answer.kind === 'charge-first' ? view.answer.first : null
  function openPlan() {
    homeScroll.current = panel.current?.scrollTop ?? 0
    setCard(0)
    setChosen(null)
    if (urgent) show([...stack, { kind: 'plan' }, { kind: 'station', point: urgent.point }])
    else open({ kind: 'plan' })
  }
  function openMap() {
    listScroll.current = panel.current?.scrollTop ?? 0
    open({ kind: 'map' })
  }
  const others = stack.find((o) => o.kind === 'others')
  const othersOf = others && view?.segments[others.index]
  /** จุดที่อยู่บนเส้นทางเปิดหน้าที่บอกแบตและเพิ่มเป็นจุดแวะได้ */
  function openStation(key: string) {
    const point = planOpen ? view.trip.points.find((p) => p.station.key === key) : undefined
    const station = stations.find((s) => s.key === key)
    if (point) open({ kind: 'station', point })
    else if (station && tab === 'near' && here && car) open({ kind: 'near-station', near: estimateNear(here.at, station) })
    else if (station) open({ kind: 'info', station })
  }
  const savedList = saved.plans.length > 0 && <SavedList plans={saved.plans} state={saved.state} onOpen={openSaved} onRemove={(plan) => void saved.remove(plan)} />
  const nextStep = missing ?? (!car ? 'car' : view ? 'plan' : null)

  return (
    <div className="app">
      {picking === null && <NavBar tab={tab} onTab={goTab} onAbout={() => open({ kind: 'about' })} />}
      <div className={`shell ${mapOnly ? 'shell-show-map' : ''} ${tab === 'near' ? 'shell-near' : ''}`}>
        <div className="shell-panel" hidden={tab !== 'near' || (picking !== null && !wide)}>
          <NearPage
            mode={wide ? 'both' : mapOnly ? 'map' : 'list'}
            here={here}
            locating={locating}
            car={car}
            startPercent={nowPercent}
            now={now}
            stations={nearStations}
            chips={chips}
            onlyReachable={nearFilter.reachable}
            filtered={activeFilters(nearFilter) > 0}
            reach={reach}
            findNear={nearby.findNear}
            notice={
              <>
                {mapNotice}
                {stationsNotice}
              </>
            }
            onPercent={setNow}
            onLocate={findHere}
            onPickOnMap={
              mapFailed
                ? null
                : () => {
                    setSpot(null)
                    open({ kind: 'pick', end: 'near' })
                  }
            }
            onType={() => open({ kind: 'near-place' })}
            onChooseCar={() => goTab('car')}
            onList={() => open({ kind: 'near-list' })}
            onMap={mapFailed ? null : close}
            onOpen={(near) => open(car ? { kind: 'near-station', near } : { kind: 'info', station: near.station })}
            onAbout={() => open({ kind: 'about' })}
          />
        </div>
        <div className="shell-panel" hidden={tab !== 'car'}>
          <CarPage
            key={JSON.stringify(car)}
            car={car}
            vehicles={vehicles}
            onSave={(input) => {
              const next = withModelSlope(input, vehicles)
              setCar(next)
              writeStored(local, CAR_KEY, next)
              goTab(beforeCar)
            }}
          />
        </div>
        <div ref={panel} className="shell-panel" hidden={tab !== 'trip' || (picking !== null && !wide)}>
        <main hidden={planOpen || mapOnly} className="scenery flex min-h-full flex-col">
          <h1 className="sr-only">จะไปไหน</h1>
          <div aria-hidden className="gantry" />
          <div className="mx-auto w-full max-w-[37.5rem]">
            <Hanging swing={`${from?.at.join()} ${to?.at.join()}`} className="divide-y-2 divide-surface">
              <PlaceField end="from" place={from} onOpen={() => open({ kind: 'from' })} />
              <PlaceField end="to" place={to} onOpen={() => open({ kind: 'to' })} />
              <button type="button" aria-label="สลับต้นทางกับปลายทาง" disabled={from === null && to === null} onClick={() => dispatch({ type: 'swap' })} className="button-round absolute top-1/2 right-2.5 -translate-y-1/2 border-surface! bg-surface text-sign disabled:opacity-60">
                <ArrowUpDown aria-hidden size={20} strokeWidth={3} />
              </button>
            </Hanging>
          </div>
          <div className="mt-4 flex flex-1 flex-col rounded-t-panel bg-surface">
            <div className="mx-auto flex w-full max-w-[37.5rem] flex-1 flex-col gap-3.5 px-4 pt-4">
              {!legs && savedList}
              {to === null && (
                <section>
                  <h2 className="mb-2 font-semibold">ตัวอย่างปลายทาง</h2>
                  <ul className="flex flex-wrap gap-2">
                    {EXAMPLES.map((name) => (
                      <li key={name}>
                        <button type="button" onClick={() => void pickExample(name)} className="button-soft chip">
                          {name}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {exampleFailed && <output className="mt-2 block text-note text-muted">โหลดรายชื่อสถานที่ไม่ได้ กดอีกครั้ง หรือแตะช่อง "ไปที่" เพื่อค้นหาแทน</output>}
                </section>
              )}
              <StartPercentSlider value={startPercent} reserve={car?.reservePercent ?? DEFAULT_RESERVE_PERCENT} onChange={(value) => dispatch({ type: 'startPercent', startPercent: value })} />
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2.5">
                <RoundTripSwitch checked={round} onChange={(checked) => dispatch({ type: 'round', round: checked })} />
                <CarButton name={car?.name ?? null} onOpen={() => goTab('car')} />
              </div>
              {mapNotice}
              {stationsNotice}
              {samePlace && <Caution>ต้นทางกับปลายทางเป็นที่เดียวกัน</Caution>}
              {loading && <LookupBusy />}
              {broken?.status === 'failed' && <LookupFailed failure={broken.failure} onRetry={() => setAttempt(attempt + 1)} />}
              {(broken?.status === 'no-route' || broken?.status === 'too-far-from-road') && <Caution alert>{`ไม่มีเส้นทางขับรถ${broken === outbound ? `ไป${names.to}` : `กลับ${names.from}`}`}</Caution>}
              {legs && (
                <>
                  {text && (
                    <output className={`appear sign m-1 flex items-center gap-3 px-3 py-2 leading-snug ${answerBoard(text.tone)}`}>
                      <AnswerMark tone={text.tone} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-title font-semibold">{text.title}</span>
                        {text.why !== null && <span className="block">{text.why}</span>}
                        <span className="block">{text.note}</span>
                      </span>
                    </output>
                  )}
                  {notices}
                </>
              )}
              {views.length > 0 && <RouteChoice routes={views} selected={routeAt} ends={ends} mapStyleUrl={wide || mapFailed ? null : mapStyleUrl} onSelect={chooseRoute} />}
              {legs && (
                <div>
                  {round && <p className="text-note text-muted">{`ไปและกลับรวม ${totalKm(legs)} กม.`}</p>}
                  <Credits battery={view !== null} climbM={climbM} />
                </div>
              )}
              {legs && savedList}
              <button type="button" onClick={() => open({ kind: 'about' })} className="flex min-h-11 items-center gap-2 self-start text-left text-note text-info underline">
                <Info aria-hidden size={16} className="shrink-0" />
                เว็บนี้ทำงานยังไง และข้อมูลมาจากไหน
              </button>
              {nextStep && (
                <div className="sticky bottom-0 -mx-4 mt-auto bg-linear-to-t from-surface from-80% px-4 pt-3 pb-4">
                  <button ref={planButton} type="button" onClick={() => (nextStep === 'plan' ? openPlan() : nextStep === 'car' ? goTab('car') : open({ kind: nextStep }))} className="button-main">
                    {nextStep !== 'plan' || (view && view.stops.length > 0 && !urgent) ? NEXT_LABELS[nextStep] : urgent ? 'ดูจุดชาร์จที่ใกล้สุด' : 'ดูแผนการเดินทาง'}
                    {nextStep === 'plan' && <ArrowRight aria-hidden size={20} strokeWidth={3} />}
                  </button>
                </div>
              )}
            </div>
          </div>
        </main>

        {planOpen && legs && text && (wide || !picking) && (
          <PlanScreen
            trip={view.trip}
            answer={view.answer}
            text={text}
            title={`${names.from} ไป ${names.to}${round ? ' แล้วกลับ' : ''} ${totalKm(legs)}\u00a0กม.`}
            names={names}
            evaluation={view.evaluation}
            segments={view.segments}
            card={card}
            onCard={setCard}
            chosen={chosen}
            notices={
              <>
                {lost.length > 0 && <Caution alert>{`${lost.join(', ')} ปิดหรือไม่มีในข้อมูลแล้ว จัดจุดแวะให้ใหม่แล้ว`}</Caution>}
                {mapNotice}
                {stationsNotice}
                <UnverifiedNotice trip={view.trip} stops={view.stops} />
                {notices}
              </>
            }
            footnote={
              <>
                <StaleNotice stops={view.stops} now={now} />
                <KeepPlan saved={savedNow} same={savedSame} full={saved.plans.length >= MAX_SAVED_PLANS} state={saved.state} pageKept={saved.pageKept} gps={isGps(from) || isGps(to)} onKeep={() => void saved.keep(makeSaved)} />
              </>
            }
            climbM={climbM}
            otherRoute={twoRoutes}
            view={wide || mapFailed ? null : { map: mapOpen, onMap: openMap, onList: close }}
            onBack={() => closeTo(1)}
            onReplan={() => edit(replanRest(view.trip, view.stops).stops, 'จัดจุดแวะให้ใหม่แล้ว', 'replan', null)}
            onReplanHere={() => open({ kind: 'replan' })}
            onChange={(index) => open({ kind: 'change', index })}
            onOpen={(point) => open({ kind: 'station', point })}
            onOthers={(index) => open({ kind: 'others', index })}
          />
        )}
        {tab === 'trip' && !planOpen && saved.removed && <UndoToast key={saved.removed.id} message="ลบแผนที่เก็บไว้แล้ว" onUndo={() => void saved.restore()} onExpire={saved.forget} />}
        {planOpen && undoable && (top?.kind === 'plan' || top?.kind === 'map') && (
          <UndoToast
            key={`${undoable.message} ${JSON.stringify(stops?.map((s) => [s.point.station.key, s.chargeTo]))}`}
            message={undoable.message}
            onUndo={() => {
              setChosen(null)
              undo()
            }}
            onExpire={forgetUndo}
          />
        )}

      </div>
      {mapUsed && !mapFailed && (
        <div className="shell-map" inert={!mapVisible}>
          {picking && (
            <div className="absolute inset-x-0 top-0 z-2 grid gap-3 border-b-[1.5px] border-ink bg-surface px-4 py-3">
              <output className="font-medium">
                {spot ? 'แตะที่อื่นเพื่อเปลี่ยน' : `แตะแผนที่เพื่อเลือก${PICK_NAMES[picking]}`}
                <span className="block text-note text-muted">ซูมเข้าก่อนแตะ จุดจะแม่นขึ้น</span>
              </output>
              <div className="flex flex-wrap gap-2.5">
                <button type="button" onClick={close} className="button-soft flex-1">
                  ยกเลิก
                </button>
                <button type="button" disabled={!spot} onClick={() => spot && pickFor && void pickAt(pickFor, spot)} className="button-soft flex-1 bg-caution! disabled:opacity-50">
                  ใช้จุดนี้
                </button>
              </div>
            </div>
          )}
          {tab === 'near' && picking === null && !wide && <div className="absolute inset-x-0 top-0 z-2 flex gap-2 overflow-x-auto px-3 py-2.5 [scrollbar-width:none]">{chips}</div>}
          {tab === 'near' && picking === null && !wide && (here !== null || locating.status === 'busy') && (
            <button type="button" onClick={findHere} disabled={locating.status === 'busy'} aria-label="หาตำแหน่งของฉันใหม่" className="button-round absolute right-3 bottom-8 z-2 bg-surface disabled:opacity-60">
              <LocateFixed aria-hidden size={20} />
            </button>
          )}
          <ErrorBoundary onError={failMap}>
            <Suspense>
              <TripMap
                stations={tab === 'near' ? nearShown : dcStations}
                connector={connector}
                onOpenStation={openStation}
                styleUrl={mapStyleUrl}
                ends={shownEnds}
                nearby={tab === 'near'}
                reach={tab === 'near' ? reach : null}
                me={me}
                track={tab === 'trip' ? track : null}
                choices={planOpen || tab !== 'trip' ? NO_ROUTES : views}
                chosen={routeAt}
                onChoose={chooseRoute}
                parts={mapParts}
                open={openLeg}
                pins={pins}
                dots={dots}
                planning={planOpen && mapVisible}
                routeKey={go ? `${from?.at.join()} ${to?.at.join()} ${form.routeIndex} ${legs?.length ?? 0}` : ''}
                visible={mapVisible}
                picking={picking !== null}
                pickNear={pickNear}
                spot={picking === null ? null : spot}
                onPick={setSpot}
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
      {(top?.kind === 'from' || top?.kind === 'to') && (
        <PlaceSearch key={top.kind} title={top.kind === 'from' ? 'ออกจากที่ไหน' : 'จะไปที่ไหน'} loadIndex={loadIndex} searchElsewhere={searchElsewhere} onPick={pick(top.kind)} onPickOnMap={mapFailed ? null : pickOnMap(top.kind)} gps={top.kind === 'from' ? { locate, onLocated: (located) => void startHere(located) } : null} onClose={close} />
      )}
      {top?.kind === 'near-place' && (
        <PlaceSearch
          title="ตอนนี้คุณอยู่แถวไหน"
          loadIndex={loadIndex}
          searchElsewhere={searchElsewhere}
          onPick={(place) => {
            pickHere(place)
            close()
          }}
          onPickOnMap={mapFailed ? null : pickOnMap('near')}
          gps={null}
          onClose={close}
        />
      )}
      {top?.kind === 'near-station' && here && car && <NearStation near={top.near} here={here} car={car} startPercent={nowPercent} now={now} findRoutes={nearby.findRoutes} findClimbs={nearby.findClimbs} apps={operatorApps} onClose={close} />}
      {top?.kind === 'info' && <StationSheet station={top.station} connector={car?.dcConnector ?? null} maxDcKw={car?.maxDcKw ?? null} apps={operatorApps} onClose={close} />}
      {top?.kind === 'replan' && view && (
        <ReplanSheet
          names={names}
          round={round}
          startPercent={nowPercent}
          reserve={view.trip.reservePercent}
          locate={locate}
          onReplan={(located, ask) => {
            close()
            void placeOf(located).then((place) => replanFrom(place, ask))
          }}
          onPickOnMap={mapFailed ? null : (ask) => startPick({ kind: 'pick', end: 'replan', ask })}
          onClose={close}
        />
      )}
      {top?.kind === 'near-filter' && <NearFilterSheet {...filterProps} brands={brands} left={nearShown.length} onClose={close} />}
      {top?.kind === 'about' && <AboutSheet reportUrl={reportUrl} onClose={close} />}
      {othersOf && view && (
        <OthersSheet
          trip={view.trip}
          segment={othersOf}
          onClose={close}
          onOpen={(point) => open({ kind: 'station', point })}
          onAdd={(point) => {
            edit(placeStop(view.trip, view.stops, null, point), `เพิ่ม ${shortName(point.station)} แล้วจัดจุดถัดไปใหม่`, 'add', point)
            close()
          }}
        />
      )}
      {top?.kind === 'change' && view && (
        <ChangeSheet
          trip={view.trip}
          stops={view.stops}
          index={top.index}
          onClose={close}
          onPick={(point) => {
            edit(placeStop(view.trip, view.stops, top.index, point), `เปลี่ยนเป็น ${shortName(point.station)} แล้วจัดจุดถัดไปใหม่`, 'change', point)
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
            // เปิดซ้อนจากรายการจุดอื่นได้ เสร็จแล้วกลับไปที่แผน
            if (done) closeTo(stack.findIndex((o) => o.kind === 'others' || o.kind === 'station'))
          }}
        />
      )}
    </div>
  )
}

const NO_ROUTES: readonly RouteView[] = []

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
  const name = shortName(point.station)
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
      onAdd={() => onEdit(placeStop(trip, stops, null, point), `เพิ่ม ${name} แล้วจัดจุดถัดไปใหม่`, 'add', true)}
      onRemove={() => onEdit(removeStop(stops, index), `เอา ${name} ออกแล้ว`, 'remove', true)}
    />
  )
}
