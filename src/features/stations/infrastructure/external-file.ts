import { z } from 'zod'
import { externalInputSchema, type ExternalInput } from '../domain/external.ts'

const COLUMNS = ['id', 'name', 'lat', 'lng', 'source', 'operator', 'openHours', 'type', 'connector', 'kw', 'cabinetKw', 'count'] as const
const CHARGER = ['type', 'connector', 'kw', 'cabinetKw', 'count'] as const
const NUMBERS: ReadonlySet<string> = new Set(['lat', 'lng', 'kw', 'cabinetKw', 'count'])

const isCharger = ([h]: readonly [string, unknown]) => CHARGER.some((c) => c === h)

/** รองรับช่องในเครื่องหมายคำพูดที่มีจุลภาค ขึ้นบรรทัดใหม่ และ "" */
function csvRows(csv: string): string[][] {
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i]
    if (quoted && c === '"' && csv[i + 1] === '"') {
      cell += '"'
      i++
    } else if (c === '"') quoted = !quoted
    else if (quoted || (c !== ',' && c !== '\n')) cell += c === '\r' && !quoted ? '' : c
    else {
      rows.at(-1)?.push(cell.trim())
      cell = ''
      if (c === '\n') rows.push([])
    }
  }
  if (quoted) throw new Error('CSV: เครื่องหมายคำพูดปิดไม่ครบ')
  rows.at(-1)?.push(cell.trim())
  return rows.filter((r) => r.some((x) => x !== ''))
}

/** หนึ่งแถวต่อหัวชาร์จหนึ่งแบบ แถวที่ช่องอื่นเหมือนกันหมดเป็นจุดเดียวกัน */
function fromCsv(csv: string): unknown[] {
  const [head = [], ...rows] = csvRows(csv)
  const strange = head.filter((h) => !COLUMNS.some((c) => c === h))
  if (strange.length > 0) throw new Error(`CSV: ไม่รู้จักคอลัมน์ ${strange.join(', ')} ใช้ได้แค่ ${COLUMNS.join(', ')}`)
  const stations = new Map<string, { chargers: unknown[] }>()
  rows.forEach((row, i) => {
    if (row.length !== head.length) throw new Error(`CSV: แถวข้อมูลที่ ${i + 1} มี ${row.length} ช่อง แต่หัวตารางมี ${head.length}`)
    const filled = head.flatMap((h, n) => (row[n] ? [[h, NUMBERS.has(h) ? Number(row[n]) : row[n]] as const] : []))
    const base = filled.filter((f) => !isCharger(f))
    const key = JSON.stringify(base)
    const station = stations.get(key) ?? { ...Object.fromEntries(base), chargers: [] }
    const charger = filled.filter(isCharger)
    if (charger.length > 0) station.chargers.push(Object.fromEntries(charger))
    stations.set(key, station)
  })
  return [...stations.values()]
}

/** โยน error ที่บอกตำแหน่งที่ผิด */
export function parseExternal(raw: string, format: 'json' | 'csv'): ExternalInput[] {
  const body = raw.replace(/^\uFEFF/, '')
  const result = z.array(externalInputSchema).min(1).safeParse(format === 'csv' ? fromCsv(body) : JSON.parse(body))
  if (!result.success) throw new Error(z.prettifyError(result.error))
  return result.data
}
