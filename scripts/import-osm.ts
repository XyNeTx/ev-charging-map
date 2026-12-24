// ดึงจุดชาร์จทั้งประเทศจาก OpenStreetMap ลง DB รันเอง ไม่อยู่ใน check หรือ CI
import { readFile } from 'node:fs/promises'
import { osmFileSchema, type OsmStation } from '../src/features/stations/domain/schema.ts'
import { placesFileSchema } from '../src/features/places/domain/schema.ts'
import { nearestArea } from '../src/features/places/domain/area.ts'
import { rejectedOsmIds } from '../src/features/stations/domain/merge.ts'
import { convertOverpass, overpassSchema, refuseImport } from '../src/features/stations/infrastructure/overpass.ts'
import { fetchOverpass } from './overpass.ts'
import { readJson } from './read-json.ts'
import { openStations } from './station-store.ts'

function count(list: readonly string[]): string {
  const n = new Map<string, number>()
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1)
  return [...n].toSorted((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')
}

export async function importOsm(/** ไฟล์ raw data ที่ export จาก overpass-turbo.eu ไม่ใส่ = เรียก Overpass */ rawFile?: string): Promise<void> {
  const raw: unknown = rawFile === undefined ? await fetchOverpass('nwr["amenity"="charging_station"](area.th);', 'center meta') : JSON.parse(await readFile(rawFile, 'utf8'))
  const data = overpassSchema.parse(raw)

  const [db, places] = await Promise.all([openStations(), readJson('data/places.json', placesFileSchema)])
  const { osm: old, candidates } = db.sets
  const { stations, issues, skipped } = convertOverpass(data, rejectedOsmIds(candidates))

  const refused = refuseImport(data, old.stations, stations)
  if (refused !== null) throw new Error(`ไม่เขียนทับข้อมูลเดิม: ${refused}`)

  const osm = osmFileSchema.parse({
    license: old.license,
    importedAt: new Date().toISOString(),
    osmTimestamp: data.osm3s?.timestamp_osm_base ?? null,
    stations,
  })
  await db.save({ osm })

  const has = (connector: string) => stations.filter((s) => s.chargers.some((c) => c.connector === connector))
  const provinceOf = (s: OsmStation) => nearestArea(places, [s.lng, s.lat]).province
  console.log(`เดิม ${old.stations.length} จุด ใหม่ ${stations.length} จุด ตัดออก ${skipped}`)
  console.log(`รู้ชนิดหัว ${stations.filter((s) => s.chargers.length > 0).length}, CCS2 ${has('CCS2').length}, CHAdeMO ${has('CHAdeMO').length}, CCS2 ที่รู้ kW ${stations.filter((s) => s.chargers.some((c) => c.connector === 'CCS2' && c.kw !== null)).length}`)
  console.log(`จังหวัดของจุด CCS2 (ประมาณ): ${count(has('CCS2').map(provinceOf))}`)
  console.log(`ค่าที่อ่านไม่ออก ${issues.length}: ${count(issues.map((i) => `${i.tag}=${i.value}`)).slice(0, 1500)}`)
}
