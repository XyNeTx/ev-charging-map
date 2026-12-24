// บอกประเภทสถานที่และร้านในระยะ 150 ม. ของทุกจุดชาร์จ ลง data/station-places.json รันเอง ไม่อยู่ใน check หรือ CI
//   npm run import:nearby
// รันใหม่หลังเพิ่มจุดชาร์จ ร้านมาจากเว็บของแต่ละเจ้าผ่าน All the Places (CC0) และจาก OpenStreetMap
import { writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { createSurroundings, kindFromName, stationPlacesFileSchema, type PlaceKind } from '../src/features/stations/domain/place.ts'
import { mergeStations, rejectedOsmIds, type MapStation } from '../src/features/stations/domain/merge.ts'
import { candidateSchema, openFileSchema, osmFileSchema, stationSchema } from '../src/features/stations/domain/schema.ts'
import { chainSpots, osmSpots, osmVenues, outlinesSchema } from '../src/features/stations/infrastructure/nearby.ts'
import { overpassSchema } from '../src/features/stations/infrastructure/overpass.ts'
import { latestRun } from './all-the-places.ts'
import { fetchOverpass } from './overpass.ts'
import { readJson } from './read-json.ts'

const CHAINS = ['seven_eleven_th', 'cafe_amazon', 'big_c_th', 'tops_daily_th', 'central_food_retail_th', 'kfc_th', 'mcdonalds_th', 'starbucks_th', 'ptt_th']
const OSM = 'nwr["amenity"~"^(fuel|restaurant|cafe|fast_food|food_court|toilets)$"](area.th);nwr["shop"~"^(convenience|supermarket|mall|department_store)$"](area.th);nwr["tourism"~"^(hotel|motel|resort|guest_house)$"](area.th);'
const OUTLINES = '(way["amenity"="fuel"](area.th);wr["shop"~"^(mall|supermarket|department_store|convenience)$"](area.th););'
/** น้อยกว่านี้ถือว่าต้นทางมีปัญหา */
const MIN_SPOTS = 50_000
const MIN_VENUES = 3000

const [stations, candidates, osm, open, run, raw, outlines] = await Promise.all([
  readJson('data/stations.json', z.array(stationSchema)),
  readJson('data/candidates.json', z.array(candidateSchema)),
  readJson('data/osm-stations.json', osmFileSchema),
  readJson('data/open-stations.json', openFileSchema),
  latestRun(),
  fetchOverpass(OSM, 'center'),
  fetchOverpass(OUTLINES, 'tags geom'),
])
const data = overpassSchema.parse(raw)
if (data.remark !== undefined) throw new Error(`Overpass ตอบไม่ครบ: ${data.remark}`)
const chains = (await Promise.all(CHAINS.map(async (spider) => chainSpots((await run.places(spider)).features)))).flat()
const spots = [...chains, ...osmSpots(data.elements)]
const shapes = outlinesSchema.parse(outlines)
if (shapes.remark !== undefined) throw new Error(`Overpass ตอบไม่ครบ: ${shapes.remark}`)
const venues = osmVenues(shapes)
if (venues.length < MIN_VENUES) throw new Error(`ได้แปลงปั๊มและห้างแค่ ${venues.length} แห่ง ไม่เขียนทับไฟล์เดิม`)
if (spots.length < MIN_SPOTS) throw new Error(`ได้สถานที่แค่ ${spots.length} แห่ง ไม่เขียนทับไฟล์เดิม`)

/** แหล่งข้อมูลบอกไว้เอง หรือดูจากชื่อ */
function known(s: MapStation): PlaceKind | null {
  if (s.verified) {
    const { placeType } = s.station
    if (placeType === 'gas' || placeType === 'mall' || placeType === 'dealer') return placeType
  }
  return s.key.startsWith('alltheplaces/') ? 'gas' : kindFromName(s.name, s.placeName)
}

const around = createSurroundings(spots, venues)
const all = mergeStations(stations, osm.stations, rejectedOsmIds(candidates), open.stations)
const rows = all.map((s) => {
  const { place, sure, nearby } = around([s.lng, s.lat], known(s), s.operator ?? s.name)
  return [s.key, place, sure, nearby.map(({ kind, name, meters, hours }) => [kind, name, meters, hours])]
})
const { stations: checked, ...head } = stationPlacesFileSchema.parse({
  license: 'ODbL 1.0, © OpenStreetMap contributors',
  sources: [
    { name: 'OpenStreetMap', license: 'ODbL 1.0', url: 'https://www.openstreetmap.org/copyright', release: data.osm3s?.timestamp_osm_base ?? new Date().toISOString() },
    { name: 'All the Places', license: 'CC0-1.0', url: 'https://www.alltheplaces.xyz', release: run.id },
  ],
  stations: rows,
})
await writeFile(new URL('../data/station-places.json', import.meta.url), `${JSON.stringify(head).slice(0, -1)},"stations":[\n${checked.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`)

const kinds = new Map<string, number>()
for (const [, place, sure] of checked) {
  const label = place === null ? 'ไม่รู้' : sure ? place : `${place} (เดา)`
  kinds.set(label, (kinds.get(label) ?? 0) + 1)
}
console.log(`สถานที่ ${spots.length} แห่ง (จากเว็บของร้าน ${chains.length}) จุดชาร์จ ${checked.length} จุด มีของกินหรือร้านใกล้ๆ ${checked.filter(([, , , near]) => near.some(([kind]) => kind !== 'toilet')).length}`)
console.log([...kinds].toSorted((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '))
