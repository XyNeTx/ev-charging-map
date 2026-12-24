// วางแผนชาร์จของทริปแล้วพิมพ์ผล ไม่เขียนไฟล์ เรียก OSRM และ Open-Meteo จริง จึงไม่อยู่ใน check หรือ CI
//   npm run trip -- --from ลพบุรี --to เพชรบูรณ์ --via ชัยบาดาล --round --soc 85 --vehicle deepal-s07-gen1
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { placesFileSchema, type Place } from '../src/features/places/domain/schema.ts'
import { buildIndex, exactPlaces, placeLabel, type PlaceIndex } from '../src/features/places/domain/search.ts'
import { findLegs, planTrip, type LegsResult, type TripPlan } from '../src/features/planning/application/plan-trip.ts'
import { createClimbFinder } from '../src/features/planning/application/route-climbs.ts'
import type { OnRoute } from '../src/features/planning/domain/along.ts'
import { DEFAULT_RESERVE_PERCENT, shownPercent } from '../src/features/planning/domain/battery.ts'
import { alternatives, nextIfUnavailable } from '../src/features/planning/domain/fallback.ts'
import { createTrip, type Trip, type TripClimb } from '../src/features/planning/domain/trip.ts'
import { vehicleSchema, type Vehicle } from '../src/features/planning/domain/vehicle.ts'
import { routesVia } from '../src/features/routing/domain/label.ts'
import type { RouteOption } from '../src/features/routing/domain/route.ts'
import { createElevationFinder } from '../src/features/routing/infrastructure/open-meteo.ts'
import { createRouteFinder } from '../src/features/routing/infrastructure/osrm.ts'
import { mergeStations, rejectedOsmIds } from '../src/features/stations/domain/merge.ts'
import { candidateSchema, openFileSchema, osmFileSchema, stationSchema } from '../src/features/stations/domain/schema.ts'
import { isStale, needsCheck } from '../src/features/stations/domain/usable.ts'
import { stationWarnings } from '../src/features/stations/ui/labels.ts'
import { services } from '../src/shared/config.ts'
import { ServiceError } from '../src/shared/http/fetch-json.ts'
import { readJson } from './read-json.ts'

const FAR_FROM_ROAD_KM = 1

/** ข้อผิดพลาดที่ผู้ใช้แก้เองได้ พิมพ์เฉพาะข้อความ */
class UsageError extends Error {}

type Journey = { from: Place; to: Place; via: Place | null; round: boolean }
type Request = Journey & { soc: number; vehicle: Vehicle }

function findPlace(index: PlaceIndex, option: string, text: string | undefined): Place {
  if (text === undefined) throw new UsageError(`ต้องใส่ --${option}`)
  const [place, ...others] = exactPlaces(index, text)
  if (!place) throw new UsageError(`ไม่พบ "${text}" ใน places.json`)
  if (others.length > 0) throw new UsageError(`"${text}" มีหลายที่ ให้ใส่ชื่อเต็มใน --${option}\n${[place, ...others].map((p) => `  "${placeLabel(p)}"`).join('\n')}`)
  return place
}

async function readRequest(): Promise<Request> {
  const { values } = parseArgs({
    options: {
      from: { type: 'string' },
      to: { type: 'string' },
      via: { type: 'string' },
      round: { type: 'boolean', default: false },
      soc: { type: 'string' },
      vehicle: { type: 'string' },
    },
  })
  const [vehicles, places] = await Promise.all([readJson('data/vehicles.json', z.array(vehicleSchema)), readJson('data/places.json', placesFileSchema)])
  const soc = z.coerce.number().min(5).max(100).safeParse(values.soc)
  if (!soc.success) throw new UsageError('--soc ต้องเป็น % แบตตอนออก 5 ถึง 100')
  const vehicle = vehicles.find((v) => v.id === values.vehicle)
  if (!vehicle) throw new UsageError(`--vehicle ต้องเป็น ${vehicles.map((v) => v.id).join(', ')}`)
  const index = buildIndex(places)
  return {
    from: findPlace(index, 'from', values.from),
    to: findPlace(index, 'to', values.to),
    via: values.via === undefined ? null : findPlace(index, 'via', values.via),
    round: values.round,
    soc: soc.data,
    vehicle,
  }
}

async function readStations() {
  const [stations, candidates, osm, open] = await Promise.all([
    readJson('data/stations.json', z.array(stationSchema)),
    readJson('data/candidates.json', z.array(candidateSchema)),
    readJson('data/osm-stations.json', osmFileSchema),
    readJson('data/open-stations.json', openFileSchema),
  ])
  return mergeStations(stations, osm.stations, rejectedOsmIds(candidates), open.stations)
}

const endsOf = ({ from, to }: Journey, leg: number) => (leg === 0 ? ([from, to] as const) : ([to, from] as const))

function explainFailure(result: Exclude<LegsResult, { status: 'ok' }>, journey: Journey): string {
  const title = endsOf(journey, result.leg).map((p) => p.name).join(' → ')
  if (result.status === 'none-chosen') return `${title}: ไม่มีเส้นทางที่ผ่าน ${journey.via?.name ?? ''} ใน ${result.found} เส้นที่ได้`
  return `${title}: ไม่มีเส้นทางขับรถ`
}

function printLegWarnings({ legs }: Extract<LegsResult, { status: 'ok' }>, journey: Journey): void {
  for (const [leg, { route, snapKm }] of legs.entries()) {
    const [start, end] = endsOf(journey, leg)
    for (const [place, km] of [[start, snapKm.from], [end, snapKm.to]] as const) {
      if (km > FAR_FROM_ROAD_KM) console.log(`เตือน  ${place.name} ห่างถนน ${km.toFixed(1)} กม. ไม่ได้รวมในแผน`)
    }
    if (route.ferries.length > 0) console.log(`เตือน  ${start.name} → ${end.name} ต้องข้ามเรือ ไม่ได้คิดแบตช่วงบนเรือ`)
  }
}

function describePoint({ station: s, km, offKm, backup }: OnRoute, { now, dcConnector }: Trip): string {
  return [
    `กม. ${km.toFixed(0)}`,
    backup ? `(จุดสำรอง ห่าง ${offKm.toFixed(1)} กม.)` : '',
    s.name ?? s.operator ?? 'ไม่ทราบชื่อ',
    `[${s.key}]`,
    s.verified ? 'ตรวจแล้ว' : 'ยังไม่ได้ตรวจ',
    s.verified && isStale(s.station, now) ? 'ข้อมูลเก่า' : '',
    ...stationWarnings(s, dcConnector).map((w) => `| ${w}`),
  ]
    .filter((x) => x !== '')
    .join(' ')
}

function printStops({ trip, plan, evaluation }: TripPlan): void {
  for (const [i, { point, arrive, chargeTo }] of evaluation.stops.entries()) {
    if (arrive === null || chargeTo === null) continue
    console.log(`\n${i + 1}. ${point.leg === 0 ? 'ขาไป' : 'ขากลับ'} ${describePoint(point, trip)}`)
    console.log(`   เหลือ ${shownPercent(arrive)}% ชาร์จถึง ${shownPercent(chargeTo)}%`)
    const next = nextIfUnavailable(trip, point, arrive)
    console.log(`   ถ้าชาร์จที่นี่ไม่ได้: ${next ? `อีก ${next.driveKm.toFixed(0)} กม. ${next.arrive <= 0 ? 'ไปไม่ถึง' : `เหลือ ${shownPercent(next.arrive)}%`} ${describePoint(next.point, trip)}` : 'ไม่พบจุดถัดไปในข้อมูลของเรา'}`)
    for (const option of alternatives(trip, plan.stops, i)) console.log(`   แวะแทนได้: เหลือ ${shownPercent(option.arrive)}% ${describePoint(option.point, trip)}`)
  }
}

function printPlan({ from, to, round, soc, vehicle }: Request, routes: readonly RouteOption[], tripPlan: TripPlan): void {
  const { trip, plan, evaluation, gaps } = tripPlan
  console.log(`\n${from.name} → ${to.name}${round ? ` → ${from.name}` : ''}  ${routes.map((r) => `${r.distanceKm.toFixed(0)} กม.`).join(' + ')}`)
  console.log(`${vehicle.name}  ออกด้วย ${soc}%  สำรอง ${trip.reservePercent}%  1% ต่อ ${vehicle.kmPerPercent} กม. (ค่าประมาณ)`)
  console.log(trip.climb ? `รวมทางขึ้นเขา ${trip.climb.parts.reduce((sum, c) => sum + c.climbM, 0).toFixed(0)} ม. แล้ว\n` : 'เตือน  หาความสูงไม่ได้ ยังไม่รวมการขึ้นเขา\n')
  if (plan.complete) console.log(plan.stops.length === 0 ? 'ไม่ต้องแวะชาร์จ' : `แวะชาร์จ ${plan.stops.length} ครั้ง`)
  else console.log(`วางแผนได้ถึง กม. ${plan.reachKm.toFixed(0)} หลังจากนี้ไม่พบจุดในข้อมูลของเรา อาจมีจุดที่เรายังไม่รู้`)
  printStops(tripPlan)
  if (plan.complete && evaluation.end.arrive !== null) console.log(`\nถึง${round ? from.name : to.name}เหลือ ${shownPercent(evaluation.end.arrive)}%`)
  const unsure = plan.stops.filter((s) => needsCheck(s.point.station, trip.dcConnector)).length
  if (unsure > 0) console.log(`มี ${unsure} จุดที่ยังไม่ยืนยันหรือไม่รู้ชนิดหัวชาร์จ`)
  for (const g of gaps) console.log(`ไม่พบจุดที่รู้ว่าใช้กับรถนี้ได้ ${g.driveKm.toFixed(0)} กม. (กม. ${g.fromKm.toFixed(0)} ถึง ${g.toKm.toFixed(0)}) อาจมีจุดที่เรายังไม่รู้`)
  if (plan.stops.length > 0) console.log('เช็กสถานะในแอปผู้ให้บริการก่อนออก')
}

/** หาความสูงไม่ได้ก็ยังวางแผนทางราบได้ */
async function findClimb(routes: readonly RouteOption[], { climbPercentPer100m, descentPercentPer100m }: Vehicle): Promise<TripClimb | null> {
  try {
    const parts = await createClimbFinder(createElevationFinder({ baseUrl: services.elevationUrl }))(routes)
    return { parts, climbPercentPer100m, descentPercentPer100m }
  } catch (error) {
    if (error instanceof ServiceError) return null
    throw error
  }
}

async function main(): Promise<void> {
  const [request, stations] = await Promise.all([readRequest(), readStations()])
  const { from, to, via, round, soc, vehicle } = request
  const { find } = createRouteFinder({ baseUrl: services.osrmBaseUrl })
  const found = await findLegs(find, { from: from.at, to: to.at, round, choose: (routes) => (via ? routesVia(routes, via.at) : routes)[0] })
  if (found.status !== 'ok') throw new UsageError(explainFailure(found, request))
  printLegWarnings(found, request)
  const routes = found.legs.map((l) => l.route)
  printPlan(request, routes, planTrip(createTrip(routes, stations, { startPercent: soc, reservePercent: DEFAULT_RESERVE_PERCENT, dcConnector: vehicle.dcConnector, kmPerPercent: vehicle.kmPerPercent, now: new Date(), climb: await findClimb(routes, vehicle) })))
}

try {
  await main()
} catch (error) {
  if (!(error instanceof UsageError || error instanceof ServiceError)) throw error
  console.error(error.message)
  process.exitCode = 1
}
