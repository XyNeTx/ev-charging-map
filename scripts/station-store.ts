import { saveSets } from '../src/features/stations/application/save-sets.ts'
import type { StationSets } from '../src/features/stations/domain/sets.ts'
import { createStationDb } from '../src/features/stations/infrastructure/station-db.ts'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { readJson } from './read-json.ts'

/** DB ใน DATABASE_URL กับขอบเขตประเทศที่ใช้ตรวจพิกัด */
export async function stationStore() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error('ไม่พบ DATABASE_URL ใส่ใน .env.local ก่อน')
  const { rings } = await readJson('data/thailand-boundary.json', boundarySchema)
  return { store: createStationDb(databaseUrl), thailand: rings }
}

/** อ่านข้อมูลจุดชาร์จจาก DB save ตรวจข้อมูลก่อนเขียนเสมอ */
export async function openStations() {
  const { store, thailand } = await stationStore()
  const stored = await store.read()
  return {
    ...stored,
    save: (changes: Partial<StationSets>, version = stored.version) => saveSets(store, { ...stored, version }, changes, thailand, new Date()),
  }
}
