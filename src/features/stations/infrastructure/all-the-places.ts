import { z } from 'zod'
import { insideRings, type LngLat } from '../../../shared/geo/distance.ts'
import type { OpenStation } from '../domain/schema.ts'

/** แต่ละ spider มี field อื่นอีกมาก อ่านเฉพาะที่ใช้ */
export const placesSchema = z.object({
  features: z.array(
    z.object({
      properties: z.record(z.string(), z.unknown()),
      geometry: z.object({ coordinates: z.unknown() }).nullish(),
    }),
  ),
})

type Properties = Record<string, unknown>
const point = z.tuple([z.number(), z.number()])
const read = (p: Properties, key: string) => {
  const value = p[key]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

/** ที่อยู่ของ Shell เป็นตัวใหญ่ล้วนและย่อแบบ T.NONG HONG A.THUNGSONG */
const titleCase = (text: string) => text.toLowerCase().replace(/(^|[\s.(-])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())

type Chain = { operator: string; name: (p: Properties) => string }

export const CHAINS: Record<'ptt_th' | 'shell', Chain> = {
  ptt_th: { operator: 'EV Station PluZ', name: (p) => `PTT ${(read(p, 'branch') ?? '').replace(/^สถานีบริการ\s*/, '')}`.trim() },
  shell: { operator: 'Shell Recharge', name: (p) => `Shell ${titleCase(read(p, 'addr:city') ?? '').replace(/\b(T|A|Kw|Kt)\.\s*/g, '')}`.trim() },
}

const hasCharger = (p: Properties) => p['fuel:electricity'] === 'yes' || p['amenity'] === 'charging_station'

/** เฉพาะสาขาในไทยที่บอกว่ามีที่ชาร์จ แหล่งนี้ไม่บอกชนิดหัวและกำลัง */
export function convertPlaces(data: z.infer<typeof placesSchema>, spider: keyof typeof CHAINS, updatedAt: string, thailand: readonly (readonly LngLat[])[]): OpenStation[] {
  const { operator, name } = CHAINS[spider]
  const stations = new Map<string, OpenStation>()
  for (const { properties: p, geometry } of data.features) {
    const at = point.safeParse(geometry?.coordinates)
    const ref = read(p, 'ref')
    if (!hasCharger(p) || !at.success || ref === null || !insideRings(at.data, thailand)) continue
    const id = `alltheplaces/${spider}/${ref}`
    stations.set(id, { id, source: 'alltheplaces', name: name(p), operator, placeName: read(p, 'addr:full') ?? read(p, 'addr:street_address'), lat: at.data[1], lng: at.data[0], updatedAt })
  }
  return [...stations.values()].toSorted((a, b) => (a.id < b.id ? -1 : 1))
}
