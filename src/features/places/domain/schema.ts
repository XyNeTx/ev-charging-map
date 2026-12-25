import { z } from 'zod'
import { lat, lng, text } from '../../../shared/schema-fields.ts'

/** เก็บเป็นแถวสั้นเพื่อให้ไฟล์เล็ก: [ชื่อ, ชื่ออังกฤษ, ลำดับจังหวัด, ระดับ, lat, lng, ลำดับอำเภอของตำบล] */
export const placesFileSchema = z.strictObject({
  source: text,
  commit: text,
  provinces: z.array(text).min(1),
  districts: z.array(text).min(1),
  places: z.array(z.tuple([text, z.string(), z.int().nonnegative(), z.enum(['province', 'district', 'subdistrict']), lat, lng, z.int().nonnegative().nullable()])).min(1),
})

export type PlacesFile = z.infer<typeof placesFileSchema>

const centerRow = z.tuple([z.int().positive(), lat, lng])

/** พิกัดทางการ ใช้แทนชุดหลักเมื่อไม่มีพิกัด อยู่นอกประเทศ หรือคลาดเกิน 15 กม. แต่ละแถว: [รหัส, lat, lng] */
export const adminCentersSchema = z.strictObject({
  source: text,
  license: z.literal('CC BY-IGO'),
  retrievedAt: z.iso.date(),
  districts: z.array(centerRow),
  subdistricts: z.array(centerRow).min(1),
})

export const placeKindSchema = z.enum(['แขวง', 'สนามบิน', 'สถานีรถไฟ', 'สถานีขนส่ง', 'โรงพยาบาล', 'มหาวิทยาลัย', 'ห้างสรรพสินค้า', 'ตลาด', 'ท่าเรือ', 'ด่านชายแดน', 'ศูนย์ประชุม', 'วัด', 'ศาสนสถาน', 'อุทยานแห่งชาติ', 'เขตอนุรักษ์', 'น้ำตก', 'หาด', 'น้ำพุร้อน', 'จุดชมวิว', 'พิพิธภัณฑ์', 'สวนสัตว์', 'สวนสนุก', 'โบราณสถาน', 'อนุสาวรีย์', 'สถานที่ท่องเที่ยว'])

/** สร้างด้วย npm run import:places ห้ามแก้มือ แต่ละแถว: [ชื่อ, ชื่ออังกฤษ, ประเภท, อำเภอ, จังหวัด, lat, lng] แยกไฟล์เพราะ license ต่างจาก places.json */
export const osmPlacesFileSchema = z.strictObject({
  license: z.literal('ODbL 1.0, © OpenStreetMap contributors'),
  osmTimestamp: z.iso.datetime({ offset: true }),
  places: z.array(z.tuple([text, z.string(), placeKindSchema, z.string(), text, lat, lng])),
})

export type OsmPlacesFile = z.infer<typeof osmPlacesFileSchema>

export const placeSchema = z.strictObject({
  name: text,
  /** คำขยายใต้ชื่อ รายการใน places.json มีจังหวัดเสมอ เพื่อแยกชื่อซ้ำ */
  detail: z.string(),
  at: z.tuple([lng, lat]).readonly(),
})

/** accuracyM มีเฉพาะตำแหน่งจาก GPS ซึ่งห้ามเก็บลงเครื่องเอง จึงไม่อยู่ใน placeSchema แผนที่ผู้ใช้กดเก็บตัดช่องนี้ออก */
export type Place = z.infer<typeof placeSchema> & { accuracyM?: number }
