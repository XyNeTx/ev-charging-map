import { z } from 'zod'
import { slug, text } from '../../../shared/schema-fields.ts'
import { connectorSchema } from '../../stations/domain/schema.ts'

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

export type Vehicle = z.infer<typeof vehicleSchema>
