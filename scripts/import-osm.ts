// ดึงจุดชาร์จทั้งประเทศจาก OpenStreetMap ลง data/osm-stations.json รันเอง ไม่อยู่ใน check หรือ CI
//   npm run import:osm                      เรียก Overpass API
//   npm run import:osm -- --file raw.json   ใช้ไฟล์ที่ export จาก overpass-turbo.eu (raw data)
import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { candidateSchema, osmFileSchema, type OsmStation } from '../src/features/stations/domain/schema.ts'
import { placesFileSchema } from '../src/features/places/domain/schema.ts'
import { distanceKm } from '../src/shared/geo/distance.ts'
import { convertOverpass, overpassSchema, refuseImport } from '../src/features/stations/infrastructure/overpass.ts'
import { readJson } from './read-json.ts'

const ENDPOINT = 'https://overpass-api.de/api/interpreter'
const QUERY = `[out:json][timeout:180];
area["ISO3166-1"="TH"][admin_level=2]->.th;
nwr["amenity"="charging_station"](area.th);
out center meta;`

async function fromOverpass(retries = 1): Promise<unknown> {
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'User-Agent': 'ev-charging-map/0.1' },
      body: new URLSearchParams({ data: QUERY }),
      signal: AbortSignal.timeout(190_000),
    })
    if (!res.ok) throw new Error(`Overpass ตอบ HTTP ${res.status}`)
    return await res.json()
  } catch (error) {
    if (retries === 0) throw new Error(`เรียก Overpass ไม่ได้ ลอง export จาก overpass-turbo.eu แล้วใช้ --file แทน\n\n${QUERY}\n`, { cause: error })
    await new Promise((done) => setTimeout(done, 10_000))
    return fromOverpass(retries - 1)
  }
}

function count(list: readonly string[]): string {
  const n = new Map<string, number>()
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1)
  return [...n].toSorted((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')
}

const { values } = parseArgs({ options: { file: { type: 'string' } } })
const raw: unknown = values.file === undefined ? await fromOverpass() : JSON.parse(await readFile(values.file, 'utf8'))
const data = overpassSchema.parse(raw)

const [old, candidates, places] = await Promise.all([
  readJson('data/osm-stations.json', osmFileSchema),
  readJson('data/candidates.json', z.array(candidateSchema)),
  readJson('data/places.json', placesFileSchema),
])
const rejected = new Set(candidates.flatMap((c) => (c.status === 'rejected' && c.osmId !== null ? [c.osmId] : [])))
const { stations, issues, skipped } = convertOverpass(data, rejected)

const refused = refuseImport(data, old.stations.length, stations.length)
if (refused !== null) {
  console.error(`ไม่เขียนทับไฟล์เดิม: ${refused}`)
  process.exit(1)
}

const { stations: rows, ...head } = osmFileSchema.parse({
  license: old.license,
  importedAt: new Date().toISOString(),
  osmTimestamp: data.osm3s?.timestamp_osm_base ?? null,
  stations,
})
await writeFile(new URL('../data/osm-stations.json', import.meta.url), `${JSON.stringify(head).slice(0, -1)},"stations":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`)

const has = (connector: string) => stations.filter((s) => s.chargers.some((c) => c.connector === connector))
const provinceOf = (s: OsmStation) => {
  let best = { km: Infinity, name: 'ไม่ทราบ' }
  for (const [, , p, , lat, lng] of places.places) {
    const km = distanceKm([s.lng, s.lat], [lng, lat])
    if (km < best.km) best = { km, name: places.provinces[p] ?? 'ไม่ทราบ' }
  }
  return best.name
}
console.log(`เดิม ${old.stations.length} จุด ใหม่ ${stations.length} จุด ตัดออก ${skipped}`)
console.log(`รู้ชนิดหัว ${stations.filter((s) => s.chargers.length > 0).length}, CCS2 ${has('CCS2').length}, CHAdeMO ${has('CHAdeMO').length}, CCS2 ที่รู้ kW ${stations.filter((s) => s.chargers.some((c) => c.connector === 'CCS2' && c.kw !== null)).length}`)
console.log(`จังหวัดของจุด CCS2 (ประมาณ): ${count(has('CCS2').map(provinceOf))}`)
console.log(`ค่าที่อ่านไม่ออก ${issues.length}: ${count(issues.map((i) => `${i.tag}=${i.value}`)).slice(0, 1500)}`)
