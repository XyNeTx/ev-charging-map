import { z } from 'zod'
import { dateTime, lat, lng, slug, text } from '../../../shared/schema-fields.ts'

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

export type Charger = z.infer<typeof chargerSchema>
export type Connector = z.infer<typeof connectorSchema>
export type Station = z.infer<typeof stationSchema>
export type Candidate = z.infer<typeof candidateSchema>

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
