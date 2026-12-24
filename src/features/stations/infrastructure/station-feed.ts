import { z } from 'zod'
import { externalStationSchema, type ExternalStation } from '../domain/schema.ts'

/** ทุกค่าเป็นข้อความ ว่าง = ไม่ได้บอก */
export const feedSchema = z.object({
  stations: z
    .array(z.object({ name: z.string(), lat: z.string().default(''), lng: z.string().default(''), kW: z.string().default(''), availableslot: z.string().default('') }))
    .min(1),
})

/** ชื่อขึ้นต้นด้วยผู้ให้บริการ เช่น "iGreen+ ปตท. ..." เป็นของ iGreen+ ไม่ใช่ PluZ */
const OPERATORS: readonly (readonly [RegExp, string])[] = [
  [/^pea volta\b/i, 'PEA VOLTA'],
  [/^elexa\b/i, 'EleX by EGAT'],
  [/^onecharge\b/i, 'OneCharge'],
  [/^spark ev\b/i, 'SPARK EV'],
  [/^igreen\+/i, 'iGreen+'],
  [/^ei charge\b/i, 'EI Charge'],
  [/^evolt\b/i, 'Evolt'],
  [/^reversharger\b/i, 'ReverSharger'],
  [/^charge\+/i, 'Charge+'],
  [/^gac energy\b/i, 'GAC Energy'],
  [/^g powers\b/i, 'G Powers'],
  [/^ev one\b/i, 'EV One'],
  [/^(hub )?ptt\b/i, 'EV Station PluZ'],
]

const known = (value: string) => (value.trim() === '' ? null : Number(value))

/** ตัดจุดที่ยังไม่เปิดและจุดที่ไม่มีพิกัด ค่าอื่นที่อ่านไม่ได้ให้หยุดทั้งชุด เพราะรูปแบบของต้นทางเปลี่ยน */
export function convertFeed({ stations }: z.output<typeof feedSchema>, source: string, now: Date): ExternalStation[] {
  const found = stations.flatMap(({ name: raw, lat, lng, kW, availableslot }): ExternalStation[] => {
    const name = raw.replace(/\s+/g, ' ').trim()
    const at = { lat: known(lat), lng: known(lng) }
    if (/coming soon/i.test(name) || at.lat === null || at.lng === null) return []
    const operator = OPERATORS.find(([prefix]) => prefix.test(name))?.[1] ?? null
    const [cabinetKw, count] = [known(kW), known(availableslot)]
    // ต้นทางบอกกำลังตู้ ไม่บอกชนิดหัว
    const chargers = cabinetKw === null ? [] : [{ type: 'DC', connector: null, kw: null, cabinetKw, count }]
    // ต้นทางไม่มีรหัส จึงใช้พิกัดแทน
    return [externalStationSchema.parse({ id: `feed/${at.lat},${at.lng}`, name, operator, lat: at.lat, lng: at.lng, chargers, openHours: null, source, updatedAt: now.toISOString() })]
  })
  return [...new Map(found.map((s) => [s.id, s])).values()]
}
