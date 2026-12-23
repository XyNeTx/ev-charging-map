import { z } from 'zod'

const text = z.string().trim().min(1)
const dateTime = z.iso.datetime({ offset: true })
const lat = z.number().min(-90).max(90)
const lng = z.number().min(-180).max(180)
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'ใช้ a-z 0-9 และ - เท่านั้น')

export const osmIdSchema = z.string().regex(/^(node|way|relation)\/\d+$/)
export const connectorSchema = z.enum(['CCS2', 'CHAdeMO', 'Type2', 'GBT', 'other'])
export const accessSchema = z.enum(['public', 'customer', 'restricted'])

/** null = ไม่รู้ ห้ามเดา */
export const chargerSchema = z.strictObject({
  type: z.enum(['AC', 'DC']),
  connector: connectorSchema.nullable(),
  /** กำลังสูงสุดต่อหัว ไม่ใช่กำลังรวมของสถานี */
  kw: z.number().positive().max(1000).nullable(),
  count: z.int().positive().max(200).nullable(),
})

export const sourceSchema = z.strictObject({
  url: z.url({ protocol: /^https?$/ }),
  publisher: text,
  license: text,
  supports: z.array(z.enum(['name', 'operator', 'placeName', 'coordinates', 'access', 'chargers', 'openHours', 'status'])).min(1),
  checkedAt: dateTime,
})

export const stationSchema = z.strictObject({
  id: slug,
  osmId: osmIdSchema.nullable(),
  name: text,
  operator: text.nullable(),
  placeName: text.nullable(),
  placeType: z.enum(['mall', 'gas', 'hub', 'dealer', 'other']),
  lat,
  lng,
  coordPrecision: z.enum(['exact', 'venue']),
  access: accessSchema.nullable(),
  chargers: z.array(chargerSchema),
  openHours: text.nullable(),
  parkingNote: text.nullable(),
  note: text.nullable(),
  status: z.enum(['active', 'unavailable', 'closed']),
  sources: z.array(sourceSchema).min(1),
  ownerVerifiedAt: dateTime.nullable(),
})

export const candidateSchema = z.strictObject({
  id: slug,
  osmId: osmIdSchema.nullable(),
  name: text,
  operator: text.nullable(),
  lat,
  lng,
  reason: text,
  sources: z.array(sourceSchema),
  foundAt: dateTime,
  status: z.enum(['pending', 'rejected']),
})

export const vehicleSchema = z.strictObject({
  id: slug,
  name: text,
  dcConnector: connectorSchema.nullable(),
  acConnector: connectorSchema.nullable(),
  batteryKwh: z.number().min(5).max(250).nullable(),
  maxDcKw: z.number().min(1).max(500).nullable(),
  maxAcKw: z.number().min(1).max(500).nullable(),
  kmPerPercent: z.number().min(0.5).max(15),
  climbPercentPer100m: z.number().min(0).max(5),
  descentPercentPer100m: z.number().min(0).max(5),
})

export const boundarySchema = z.object({
  rings: z.array(z.array(z.tuple([lng, lat])).min(4)).min(1),
})

export type Charger = z.infer<typeof chargerSchema>
export type Connector = z.infer<typeof connectorSchema>
export type Station = z.infer<typeof stationSchema>
export type Candidate = z.infer<typeof candidateSchema>
export type Vehicle = z.infer<typeof vehicleSchema>

/** เก็บเป็นแถวสั้นเพื่อให้ไฟล์เล็ก: [ชื่อ, ชื่ออังกฤษ, ลำดับจังหวัด, ระดับ, lat, lng] */
export const placesFileSchema = z.strictObject({
  source: text,
  commit: text,
  provinces: z.array(text).min(1),
  places: z.array(z.tuple([text, z.string(), z.int().nonnegative(), z.enum(['province', 'district', 'subdistrict']), lat, lng])).min(1),
})

export type PlacesFile = z.infer<typeof placesFileSchema>

export const osmStationSchema = z.strictObject({
  osmId: osmIdSchema,
  name: text.nullable(),
  operator: text.nullable(),
  lat,
  lng,
  access: accessSchema.nullable(),
  chargers: z.array(chargerSchema),
  openHours: text.nullable(),
  osmEditedAt: dateTime.nullable(),
})

/** สร้างด้วย npm run import:osm ห้ามแก้มือ importedAt เป็น null = ยังไม่เคย import */
export const osmFileSchema = z.strictObject({
  license: z.literal('ODbL 1.0, © OpenStreetMap contributors'),
  importedAt: dateTime.nullable(),
  osmTimestamp: dateTime.nullable(),
  stations: z.array(osmStationSchema),
})

export type OsmStation = z.infer<typeof osmStationSchema>
export type OsmFile = z.infer<typeof osmFileSchema>
