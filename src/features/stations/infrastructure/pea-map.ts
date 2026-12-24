import { distanceKm } from '../../../shared/geo/distance.ts'
import type { Station } from '../domain/schema.ts'

export type PeaRow = { name: string; layer: string; address: string | null; lat: number; lng: number; openHours: string | null }

const PAGE = 'https://peavoltaev.pea.co.th/pea-volta-charging-stations/'
const SAME_KM = 0.15
/** ห่างกว่านี้จึงถือว่าเป็นจุดใหม่ ระหว่างสองค่านี้ไม่แน่ใจ */
const NEW_KM = 0.3
const SAME_NEW_KM = 0.1

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function text(raw: string | undefined): string | null {
  const plain = raw
    ?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(amp|lt|gt|quot|apos);/g, (_, cdata: string | undefined, entity: string | undefined) => cdata ?? ENTITIES[entity ?? ''] ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  return plain ? plain : null
}

const data = (placemark: string, ...names: string[]) =>
  names.map((n) => text(new RegExp(`<Data name="${n}">\\s*<value>([\\s\\S]*?)</value>`).exec(placemark)?.[1])).find((v) => v !== null) ?? null

function hours(value: string | null): string | null {
  const found = /(\d{1,2})[.:](\d{2})\s*(?:น\.?)?\s*[-–]\s*(\d{1,2})[.:](\d{2})/.exec(value ?? '')
  if (!found) return null
  const [, h1 = '', m1 = '', h2 = '', m2 = ''] = found
  const open = `${h1.padStart(2, '0')}:${m1}`
  const close = `${h2.padStart(2, '0')}:${m2}`
  const end = close === '00:00' ? '24:00' : close
  return open === '00:00' && (end === '24:00' || end === '23:59') ? '24/7' : `${open}-${end}`
}

/** อ่านเฉพาะรายการที่มีพิกัด ชั้น (Folder) บอกกำลังของตู้ */
export const parsePeaMap = (kml: string): PeaRow[] =>
  kml.split('<Folder>').slice(1).flatMap((folder) => {
    const layer = text(/<name>([\s\S]*?)<\/name>/.exec(folder)?.[1]) ?? ''
    return [...folder.matchAll(/<Placemark[\s>][\s\S]*?<\/Placemark>/g)].flatMap(([placemark]): PeaRow[] => {
      const name = text(/<name>([\s\S]*?)<\/name>/.exec(placemark)?.[1])
      const at = /<Point>\s*<coordinates>\s*(-?[\d.]+),(-?[\d.]+)/.exec(placemark)
      if (name === null || !at) return []
      return [{ name, layer, address: data(placemark, 'ที่อยู่สถานี', 'ที่อยู่'), lat: Number(at[2]), lng: Number(at[1]), openHours: hours(data(placemark, 'เวลาทำการ')) }]
    })
  })

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => distanceKm([a.lng, a.lat], [b.lng, b.lat])

const source = (supports: Station['sources'][number]['supports'], checkedAt: string) => ({ url: PAGE, publisher: 'การไฟฟ้าส่วนภูมิภาค (PEA)', license: 'ไม่พบเงื่อนไขการนำไปใช้ซ้ำ', supports, checkedAt })

const layerKw = (layer: string) => {
  const kw = /(\d+)\s*kW/i.exec(layer)?.[1]
  return kw === undefined ? undefined : Number(kw)
}

const hoursOf = (rows: readonly PeaRow[]) => [...new Set(rows.flatMap((r) => r.openHours ?? []))]

function newStation({ name, layer, address, lat, lng }: PeaRow, openHours: string | null, checkedAt: string): Station {
  const kw = layerKw(layer)
  const supports: Station['sources'][number]['supports'] = ['name', 'operator', 'coordinates']
  if (address !== null) supports.push('placeName')
  if (kw !== undefined) supports.push('chargers')
  if (openHours !== null) supports.push('openHours')
  return {
    // มาจากพิกัด จะได้ไม่เปลี่ยนเมื่อลำดับในแผนที่เปลี่ยน
    id: `pea-map-${lat.toFixed(4)}-${lng.toFixed(4)}`.replaceAll('.', '-'),
    osmId: null,
    name,
    operator: 'PEA VOLTA',
    placeName: address,
    placeType: 'other',
    lat,
    lng,
    coordPrecision: 'venue',
    access: null,
    chargers: kw === undefined ? [] : [{ type: 'DC', connector: null, kw: null, cabinetKw: kw, count: null }],
    openHours,
    parkingNote: null,
    note: 'อ้างอิงแผนที่สถานีของ PEA ซึ่งไม่บอกชนิดหัว เช็กในแอป PEA VOLTA ก่อนไป',
    status: 'active',
    sources: [source(supports, checkedAt)],
    ownerVerifiedAt: null,
  }
}

/** จุดที่ย้ายไป candidates แล้วไม่เพิ่มกลับมา และไม่ต้องรายงานเวลาขัดกัน */
export function withoutHeld({ stations, conflicts }: { stations: readonly Station[]; conflicts: readonly string[] }, candidates: readonly { id: string }[]): { stations: Station[]; conflicts: string[] } {
  const held = new Set(candidates.map((c) => c.id))
  return { stations: stations.filter((s) => !held.has(s.id)), conflicts: conflicts.filter((c) => !held.has(c.split(':')[0] ?? '')) }
}

/** จุดที่ไม่เปลี่ยนคืนตัวเดิม สคริปต์จึงรู้ว่าบรรทัดไหนต้องเขียนใหม่ */
export function applyPeaMap(stations: readonly Station[], rows: readonly PeaRow[], checkedAt: string): { stations: Station[]; added: string[]; missing: string[]; unsure: string[]; conflicts: string[] } {
  const missing: string[] = []
  const conflicts: string[] = []
  const updated = stations.map((s) => {
    if (!s.id.startsWith('pea-volta')) return s
    const near = rows.filter((r) => km(r, s) <= SAME_KM).toSorted((a, b) => km(a, s) - km(b, s))
    if (near.length === 0) missing.push(s.id)
    if (s.openHours !== null) return s
    let found = hoursOf(near)
    if (found.length > 1) {
      // แผนที่มีหนึ่งแถวต่อกำลังตู้ แถวที่ขัดกันเชื่อเฉพาะแถวของตู้ที่สถานีมี
      const heads = new Set(s.chargers.flatMap((c) => [c.kw, c.cabinetKw]))
      const own = hoursOf(near.filter((r) => {
        const kw = layerKw(r.layer)
        // ไม่รู้กำลังทั้งสองฝั่งไม่ได้แปลว่าตู้เดียวกัน
        return kw !== undefined && heads.has(kw)
      }))
      if (own.length === 1) found = own
    }
    const [openHours, other] = found
    if (other !== undefined) conflicts.push(`${s.id}: ${found.join(', ')}`)
    return openHours === undefined || other !== undefined ? s : { ...s, openHours, sources: [...s.sources, source(['openHours'], checkedAt)] }
  })
  const groups: [PeaRow, ...PeaRow[]][] = []
  const unsure: string[] = []
  for (const row of rows) {
    const closest = Math.min(...stations.map((s) => km(s, row)))
    if (closest > NEW_KM) {
      const group = groups.find(([first]) => km(first, row) <= SAME_NEW_KM)
      if (group) group.push(row)
      else groups.push([row])
    } else if (closest > SAME_KM) unsure.push(row.name)
  }
  const fresh = groups.map((group) => {
    const found = hoursOf(group)
    const station = newStation(group[0], found.length === 1 ? (found[0] ?? null) : null, checkedAt)
    if (found.length > 1) conflicts.push(`${station.id}: ${found.join(', ')}`)
    return station
  })
  return { stations: [...updated, ...fresh], added: fresh.map((s) => s.id), missing, unsure, conflicts }
}
