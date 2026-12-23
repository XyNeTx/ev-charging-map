// วางแผนชาร์จของทริปแล้วพิมพ์ผล ไม่เขียนไฟล์ เรียก OSRM จริง จึงไม่อยู่ใน check หรือ CI
//   npm run trip -- --from ลพบุรี --to เพชรบูรณ์ --via ชัยบาดาล --round --soc 85 --vehicle deepal-s07-gen1
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { services } from '../src/shared/config.ts'
import { mergeStations, type MapStation } from '../src/features/stations/domain/merge.ts'
import { candidateSchema, osmFileSchema, stationSchema } from '../src/features/stations/domain/schema.ts'
import { placesFileSchema } from '../src/features/places/domain/schema.ts'
import { vehicleSchema } from '../src/features/planning/domain/vehicle.ts'
import type { LngLat } from '../src/shared/geo/distance.ts'
import { ServiceError } from '../src/shared/http/fetch-json.ts'
import type { OnRoute } from '../src/features/planning/domain/along.ts'
import { DEFAULT_RESERVE_PERCENT, shownPercent } from '../src/features/planning/domain/battery.ts'
import { alternatives, nextIfUnavailable } from '../src/features/planning/domain/fallback.ts'
import { autoPlan } from '../src/features/planning/domain/auto-plan.ts'
import { createTrip, evaluate } from '../src/features/planning/domain/trip.ts'
import { isStale } from '../src/features/stations/domain/usable.ts'
import { longGaps } from '../src/features/planning/domain/gaps.ts'
import { buildIndex, exactPlaces, placeLabel, type Place, type PlaceIndex } from '../src/features/places/domain/search.ts'
import { routesVia } from '../src/features/routing/domain/label.ts'
import { createRouteFinder } from '../src/features/routing/infrastructure/osrm.ts'
import type { RouteOption } from '../src/features/routing/domain/route.ts'
import { readJson } from './read-json.ts'

const FAR_FROM_ROAD_KM = 1

/** ข้อผิดพลาดที่ผู้ใช้แก้เองได้ พิมพ์เฉพาะข้อความ */
class UsageError extends Error {}

function findPlace(index: PlaceIndex, option: string, text: string | undefined): Place {
  if (text === undefined) throw new UsageError(`ต้องใส่ --${option}`)
  const [place, ...others] = exactPlaces(index, text)
  if (!place) throw new UsageError(`ไม่พบ "${text}" ใน places.json`)
  if (others.length > 0) throw new UsageError(`"${text}" มีหลายที่ ให้ใส่ชื่อเต็มใน --${option}\n${[place, ...others].map((p) => `  "${placeLabel(p)}"`).join('\n')}`)
  return place
}

const finder = createRouteFinder({ baseUrl: services.osrmBaseUrl })

async function findLeg(from: Place, to: Place, via: Place | null): Promise<RouteOption> {
  const result = await finder.find(from.at, to.at)
  const title = `${from.name} → ${to.name}`
  if (result.status !== 'ok') throw new UsageError(`${title}: ไม่มีเส้นทางขับรถ`)
  const { snapKm } = result
  for (const [place, km] of [[from, snapKm.from], [to, snapKm.to]] as const) {
    if (km > FAR_FROM_ROAD_KM) console.log(`เตือน  ${place.name} ห่างถนน ${km.toFixed(1)} กม. ไม่ได้รวมในแผน`)
  }
  const at: LngLat | undefined = via?.at
  const [route] = at ? routesVia(result.routes, at) : result.routes
  if (!route) throw new UsageError(`${title}: ไม่มีเส้นทางที่ผ่าน ${via?.name ?? ''} ใน ${result.routes.length} เส้นที่ได้`)
  if (route.ferries.length > 0) console.log(`เตือน  ${title} ต้องข้ามเรือ ไม่ได้คิดแบตช่วงบนเรือ`)
  return route
}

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

async function main(): Promise<void> {
  const [stations, candidates, vehicles, osm, places] = await Promise.all([
    readJson('data/stations.json', z.array(stationSchema)),
    readJson('data/candidates.json', z.array(candidateSchema)),
    readJson('data/vehicles.json', z.array(vehicleSchema)),
    readJson('data/osm-stations.json', osmFileSchema),
    readJson('data/places.json', placesFileSchema),
  ])
  const soc = z.coerce.number().min(5).max(100).safeParse(values.soc)
  if (!soc.success) throw new UsageError('--soc ต้องเป็น % แบตตอนออก 5 ถึง 100')
  const vehicle = vehicles.find((v) => v.id === values.vehicle)
  if (!vehicle) throw new UsageError(`--vehicle ต้องเป็น ${vehicles.map((v) => v.id).join(', ')}`)

  const index = buildIndex(places)
  const from = findPlace(index, 'from', values.from)
  const to = findPlace(index, 'to', values.to)
  const via = values.via === undefined ? null : findPlace(index, 'via', values.via)
  const legs = [await findLeg(from, to, via)]
  if (values.round) legs.push(await findLeg(to, from, via))

  const now = new Date()
  const rejected = new Set(candidates.flatMap((c) => (c.status === 'rejected' && c.osmId !== null ? [c.osmId] : [])))
  const trip = createTrip(legs, mergeStations(stations, osm.stations, rejected), {
    startPercent: soc.data,
    reservePercent: DEFAULT_RESERVE_PERCENT,
    dcConnector: vehicle.dcConnector,
    kmPerPercent: vehicle.kmPerPercent,
    now,
  })
  const plan = autoPlan(trip)
  const result = evaluate(trip, plan.stops)

  const describe = (s: MapStation) =>
    [
      s.name ?? s.operator ?? 'ไม่ทราบชื่อ',
      `[${s.key}]`,
      s.verified ? 'ตรวจแล้ว' : 'ยังไม่ได้ตรวจ',
      s.verified && isStale(s.station, now) ? 'ข้อมูลเก่า' : '',
      s.access === null ? 'ไม่ทราบว่าเปิดให้คนทั่วไปไหม' : '',
    ]
      .filter((x) => x !== '')
      .join(' ')
  const where = (p: OnRoute) => `กม. ${p.km.toFixed(0)}${p.backup ? ` (จุดสำรอง ห่าง ${p.offKm.toFixed(1)} กม.)` : ''} ${describe(p.station)}`

  console.log(`\n${from.name} → ${to.name}${values.round ? ` → ${from.name}` : ''}  ${legs.map((l) => `${l.distanceKm.toFixed(0)} กม.`).join(' + ')}`)
  console.log(`${vehicle.name}  ออกด้วย ${soc.data}%  สำรอง ${trip.reservePercent}%  1% ต่อ ${vehicle.kmPerPercent} กม. (ค่าประมาณ ทางราบ)\n`)
  if (plan.complete) console.log(plan.stops.length === 0 ? 'ไม่ต้องแวะชาร์จ' : `แวะชาร์จ ${plan.stops.length} ครั้ง`)
  else console.log(`วางแผนได้ถึง กม. ${plan.reachKm.toFixed(0)} หลังจากนี้ไม่พบจุดในข้อมูลของเรา อาจมีจุดที่เรายังไม่รู้`)

  for (const [i, { point, arrive, chargeTo }] of result.stops.entries()) {
    if (arrive === null || chargeTo === null) continue
    console.log(`\n${i + 1}. ${point.leg === 0 ? 'ขาไป' : 'ขากลับ'} ${where(point)}`)
    console.log(`   เหลือ ${shownPercent(arrive)}% ชาร์จถึง ${shownPercent(chargeTo)}%`)
    const next = nextIfUnavailable(trip, point, arrive)
    console.log(`   ถ้าชาร์จที่นี่ไม่ได้: ${next ? `อีก ${next.driveKm.toFixed(0)} กม. ${next.arrive <= 0 ? 'ไปไม่ถึง' : `เหลือ ${shownPercent(next.arrive)}%`} ${where(next.point)}` : 'ไม่พบจุดถัดไปในข้อมูลของเรา'}`)
    for (const option of alternatives(trip, plan.stops, i)) console.log(`   แวะแทนได้: เหลือ ${shownPercent(option.arrive)}% ${where(option.point)}`)
  }

  if (plan.complete && result.end.arrive !== null) console.log(`\nถึง${values.round ? from.name : to.name}เหลือ ${shownPercent(result.end.arrive)}%`)
  const unverified = plan.stops.filter((s) => !s.point.station.verified).length
  if (unverified > 0) console.log(`มี ${unverified} จุดที่ยังไม่ได้ตรวจ`)
  for (const g of longGaps(trip)) console.log(`ไม่พบจุดในข้อมูลของเรา ${g.driveKm.toFixed(0)} กม. (กม. ${g.fromKm.toFixed(0)} ถึง ${g.toKm.toFixed(0)})`)
  if (plan.stops.length > 0) console.log('เช็กสถานะในแอปผู้ให้บริการก่อนออก')
}

try {
  await main()
} catch (error) {
  if (!(error instanceof UsageError || error instanceof ServiceError)) throw error
  console.error(error.message)
  process.exitCode = 1
}
