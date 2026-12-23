import { z } from 'zod'
import { lat, lng } from '../schema-fields.ts'

export const boundarySchema = z.object({
  rings: z.array(z.array(z.tuple([lng, lat])).min(4)).min(1),
})
