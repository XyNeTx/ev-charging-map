import { z } from 'zod'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { candidateSchema, openFileSchema, osmFileSchema, stationSchema } from '../src/features/stations/domain/schema.ts'
import { adminCentersSchema, osmPlacesFileSchema, placesFileSchema } from '../src/features/places/domain/schema.ts'
import { vehicleSchema } from '../src/features/planning/domain/vehicle.ts'
import { stationPlacesFileSchema } from '../src/features/stations/domain/place.ts'
import { mergeStations, rejectedOsmIds } from '../src/features/stations/domain/merge.ts'
import { validateData } from '../src/features/stations/domain/validate.ts'
import { readJson } from './read-json.ts'

const [stations, candidates, vehicles, boundary, places, osm, open, landmarks, surroundings] = await Promise.all([
  readJson('data/stations.json', z.array(stationSchema)),
  readJson('data/candidates.json', z.array(candidateSchema)),
  readJson('data/vehicles.json', z.array(vehicleSchema).min(1)),
  readJson('data/thailand-boundary.json', boundarySchema),
  readJson('data/places.json', placesFileSchema),
  readJson('data/osm-stations.json', osmFileSchema),
  readJson('data/open-stations.json', openFileSchema),
  readJson('data/osm-places.json', osmPlacesFileSchema),
  readJson('data/station-places.json', stationPlacesFileSchema),
  readJson('data/admin-centers.json', adminCentersSchema),
])

const { errors, warnings } = validateData({ stations, candidates, vehicles, open: open.stations, thailand: boundary.rings, now: new Date() })
for (const w of warnings) console.warn(`เตือน  ${w}`)
for (const e of errors) console.error(`ผิด  ${e}`)
const placed = new Set(surroundings.stations.map(([key]) => key))
const missing = mergeStations(stations, osm.stations, rejectedOsmIds(candidates), open.stations).filter((s) => !placed.has(s.key))
if (missing.length > 0) console.warn(`เตือน  ยังไม่รู้ประเภทสถานที่ของจุดชาร์จใหม่ ${missing.length} จุด (npm run import:nearby)`)
if (osm.importedAt === null) console.warn('เตือน  ยังไม่เคย import จุดชาร์จจาก OSM (npm run import:osm)')
console.log(`stations ${stations.length}, candidates ${candidates.length}, vehicles ${vehicles.length}, places ${places.places.length}, สถานที่ ${landmarks.places.length}, osm ${osm.stations.length}, open ${open.stations.length}: ผิด ${errors.length}, เตือน ${warnings.length}`)
if (errors.length > 0) process.exitCode = 1
