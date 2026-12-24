// ตรวจไฟล์ข้อมูลใน repo ส่วนจุดชาร์จอยู่ใน DB ตรวจตอนบันทึกและด้วย npm run validate:live
import { z } from 'zod'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { adminCentersSchema, osmPlacesFileSchema, placesFileSchema } from '../src/features/places/domain/schema.ts'
import { vehicleSchema } from '../src/features/planning/domain/vehicle.ts'
import { validateData } from '../src/features/stations/domain/validate.ts'
import { readJson } from './read-json.ts'

const [vehicles, boundary, places, landmarks] = await Promise.all([
  readJson('data/vehicles.json', z.array(vehicleSchema).min(1)),
  readJson('data/thailand-boundary.json', boundarySchema),
  readJson('data/places.json', placesFileSchema),
  readJson('data/osm-places.json', osmPlacesFileSchema),
  readJson('data/admin-centers.json', adminCentersSchema),
])

const { errors, warnings } = validateData({ stations: [], candidates: [], vehicles, open: [], thailand: boundary.rings, now: new Date() })
for (const w of warnings) console.warn(`เตือน  ${w}`)
for (const e of errors) console.error(`ผิด  ${e}`)
console.log(`vehicles ${vehicles.length}, places ${places.places.length}, สถานที่ ${landmarks.places.length}: ผิด ${errors.length}, เตือน ${warnings.length}`)
if (errors.length > 0) process.exitCode = 1
