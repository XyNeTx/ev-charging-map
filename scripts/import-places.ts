// ดึงสถานที่จาก OpenStreetMap ลง data/osm-places.json ให้ช่องค้นหา รันเอง ไม่อยู่ใน check หรือ CI
//   npm run import:places
import { writeFile } from 'node:fs/promises'
import { osmPlacesFileSchema, placesFileSchema } from '../src/features/places/domain/schema.ts'
import { convertPlaces, overpassPlacesSchema } from '../src/features/places/infrastructure/osm-places.ts'
import { fetchOverpass } from './overpass.ts'
import { readJson } from './read-json.ts'

const SELECTORS = [
  'nwr(area.th)["aeroway"="aerodrome"]["name"];nwr(area.th)["shop"="mall"]["name"];nwr(area.th)["amenity"~"^(university|hospital|bus_station|marketplace|ferry_terminal|conference_centre|exhibition_centre)$"]["name"];nwr(area.th)["barrier"="border_control"]["name"];nwr(area.th)["railway"="station"]["name"]',
  'nwr(area.th)["tourism"~"^(attraction|theme_park|zoo|museum|aquarium|viewpoint)$"]["name"];nwr(area.th)["natural"~"^(beach|waterfall|hot_spring)$"]["name"];nwr(area.th)["waterway"="waterfall"]["name"]',
  // วัดมีหลายหมื่นแห่ง เอาเฉพาะที่มีใน Wikidata
  'nwr(area.th)["historic"~"^(archaeological_site|monument|castle|ruins)$"]["name"];nwr(area.th)["boundary"="national_park"]["name"];nwr(area.th)["leisure"="nature_reserve"]["name"];nwr(area.th)["amenity"="place_of_worship"]["name"]["wikidata"];rel(area.th)["admin_level"="8"]["name"~"^แขวง"]',
]

const file = await readJson('data/places.json', placesFileSchema)
const answers = []
for (const s of SELECTORS) {
  const answer = overpassPlacesSchema.parse(await fetchOverpass(`${s};`, 'tags center'))
  if (answer.remark !== undefined) throw new Error(`Overpass ตอบไม่ครบ: ${answer.remark}`)
  answers.push(answer)
}
const places = convertPlaces(answers.flatMap((a) => a.elements), file)
if (places.length < 5000) throw new Error(`ได้แค่ ${places.length} แห่ง น้อยผิดปกติ ไม่เขียนไฟล์`)
const { places: rows, ...head } = osmPlacesFileSchema.parse({ license: 'ODbL 1.0, © OpenStreetMap contributors', osmTimestamp: answers[0]?.osm3s.timestamp_osm_base, places })
await writeFile(new URL('../data/osm-places.json', import.meta.url), `${JSON.stringify(head).slice(0, -1)},"places":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`)

const count = new Map<string, number>()
for (const r of rows) count.set(r[2], (count.get(r[2]) ?? 0) + 1)
console.log(`เขียน ${rows.length} แห่ง: ${[...count].toSorted((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`)
