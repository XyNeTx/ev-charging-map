import { z } from 'zod'
import { fetchJson } from '../../../shared/http/fetch-json.ts'
import type { Place } from '../domain/schema.ts'

const responseSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]) }),
      properties: z.object({
        name: z.string().optional(),
        street: z.string().optional(),
        district: z.string().optional(),
        city: z.string().optional(),
        county: z.string().optional(),
        state: z.string().optional(),
        countrycode: z.string().optional(),
      }),
    }),
  ),
})

type Options = { baseUrl: string; signal?: AbortSignal; fetcher?: typeof fetch; limit?: number }

/** ค้นหาสถานที่เจาะจงด้วย Photon เรียกเมื่อผู้ใช้กดค้นหาเท่านั้น ห้ามเรียกทุกตัวอักษร */
export async function geocode(text: string, { baseUrl, signal, fetcher, limit = 8 }: Options): Promise<Place[]> {
  const q = text.trim()
  if (q === '') return []
  const url = new URL(baseUrl)
  // default = ชื่อท้องถิ่น ไม่ใส่จะได้ตามภาษาของ browser
  url.search = new URLSearchParams({ q, limit: String(limit), countrycode: 'TH', lang: 'default' }).toString()
  const { features } = await fetchJson(url, responseSchema, { timeoutMs: 5000, signal, fetcher })
  return features.flatMap(({ geometry, properties: p }) => {
    const name = p.name ?? p.street
    if (!name || (p.countrycode && p.countrycode.toUpperCase() !== 'TH')) return []
    const detail = [...new Set([p.district, p.city, p.county, p.state])].filter((x) => x && x !== name).join(' ')
    return [{ name, detail, at: geometry.coordinates }]
  })
}
