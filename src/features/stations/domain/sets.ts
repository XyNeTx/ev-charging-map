import { z } from 'zod'
import { mergeStations, rejectedOsmIds, withPlaces, type MapStation } from './merge.ts'
import { stationPlacesFileSchema } from './place.ts'
import { candidateSchema, externalStationSchema, openFileSchema, osmFileSchema, osmIdSchema, stationSchema } from './schema.ts'

/** ข้อมูลจุดชาร์จทั้งหมดใน DB แต่ละชุดบันทึกแยกกัน */
export const stationSetsSchema = z.strictObject({
  /** จุดที่ตรวจแล้ว */
  checked: z.array(stationSchema),
  /** จุดรอตรวจและจุดที่ตัดทิ้ง */
  candidates: z.array(candidateSchema),
  osm: osmFileSchema,
  open: openFileSchema,
  /** ประเภทสถานที่และร้านรอบจุดชาร์จ */
  places: stationPlacesFileSchema,
  external: z.array(externalStationSchema),
})
export type StationSets = z.infer<typeof stationSetsSchema>

/** สิ่งที่ /api/stations ตอบ จุดรอตรวจและที่มาของจุดภายนอกไม่ส่งออก บอกแค่จุด OSM ที่ต้องซ่อน */
export const publicSetsSchema = stationSetsSchema.omit({ candidates: true }).extend({ external: z.array(externalStationSchema.omit({ source: true })), rejected: z.array(osmIdSchema) })
export type PublicSets = z.infer<typeof publicSetsSchema>

export const toPublic = ({ candidates, external, ...sets }: StationSets): PublicSets => ({
  ...sets,
  external: external.map(({ id, name, operator, lat, lng, chargers, openHours, updatedAt }) => ({ id, name, operator, lat, lng, chargers, openHours, updatedAt })),
  rejected: [...rejectedOsmIds(candidates)],
})

export const mapStations = ({ checked, rejected, osm, open, places, external }: PublicSets): MapStation[] =>
  withPlaces(mergeStations(checked, osm.stations, new Set(rejected), open.stations, external), places)

/** version เปลี่ยนทุกครั้งที่มีการบันทึกชุดใดชุดหนึ่ง */
export type StoredSets = { version: number; sets: StationSets }
export type StationStore = {
  read: () => Promise<StoredSets>
  /** false = มีการบันทึกอื่นหลัง version นี้ จึงไม่เขียน */
  save: (changes: Partial<StationSets>, version: number) => Promise<boolean>
}
/** รุ่นเก่าที่ยังเก็บไว้ */
export type StationHistory = {
  /** ใหม่สุดก่อน */
  history: () => Promise<{ id: number; name: string; savedAt: Date }[]>
  /** ชุดเดียวที่บันทึกในรุ่นนั้น null = ไม่มีรุ่นนี้แล้ว */
  readOld: (id: number) => Promise<Partial<StationSets> | null>
}
