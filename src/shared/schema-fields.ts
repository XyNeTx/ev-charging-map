import { z } from 'zod'

export const text = z.string().trim().min(1)
export const dateTime = z.iso.datetime({ offset: true })
export const lat = z.number().min(-90).max(90)
export const lng = z.number().min(-180).max(180)
export const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'ใช้ a-z 0-9 และ - เท่านั้น')
