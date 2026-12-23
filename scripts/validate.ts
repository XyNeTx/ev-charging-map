import { z } from 'zod'
import { boundarySchema, candidateSchema, placesFileSchema, stationSchema, vehicleSchema } from '../src/data/schema.ts'
import { validateData } from '../src/data/validate.ts'
import { readJson } from './read-json.ts'

const [stations, candidates, vehicles, boundary, places] = await Promise.all([
  readJson('data/stations.json', z.array(stationSchema)),
  readJson('data/candidates.json', z.array(candidateSchema)),
  readJson('data/vehicles.json', z.array(vehicleSchema).min(1)),
  readJson('data/thailand-boundary.json', boundarySchema),
  readJson('data/places.json', placesFileSchema),
])

const { errors, warnings } = validateData({ stations, candidates, vehicles, thailand: boundary.rings })
for (const w of warnings) console.warn(`เตือน  ${w}`)
for (const e of errors) console.error(`ผิด  ${e}`)
console.log(`stations ${stations.length}, candidates ${candidates.length}, vehicles ${vehicles.length}, places ${places.places.length}: ผิด ${errors.length}, เตือน ${warnings.length}`)
if (errors.length > 0) process.exitCode = 1
