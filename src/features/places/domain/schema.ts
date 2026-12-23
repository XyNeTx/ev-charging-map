import { z } from 'zod'
import { lat, lng, text } from '../../../shared/schema-fields.ts'

/** เก็บเป็นแถวสั้นเพื่อให้ไฟล์เล็ก: [ชื่อ, ชื่ออังกฤษ, ลำดับจังหวัด, ระดับ, lat, lng] */
export const placesFileSchema = z.strictObject({
  source: text,
  commit: text,
  provinces: z.array(text).min(1),
  places: z.array(z.tuple([text, z.string(), z.int().nonnegative(), z.enum(['province', 'district', 'subdistrict']), lat, lng])).min(1),
})

export type PlacesFile = z.infer<typeof placesFileSchema>
