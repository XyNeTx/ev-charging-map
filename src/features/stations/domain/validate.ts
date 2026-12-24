import { distanceKm, insideRings, type LngLat } from '../../../shared/geo/distance.ts'
import type { Candidate, OpenStation, Station } from './schema.ts'

export type Report = { errors: string[]; warnings: string[] }

type Input = {
  stations: readonly Station[]
  candidates: readonly Candidate[]
  vehicles: readonly { id: string }[]
  open: readonly Pick<OpenStation, 'id' | 'lat' | 'lng'>[]
  thailand: readonly (readonly LngLat[])[]
  now: Date
}

const DAY_MS = 86_400_000

const NEAR_KM = 0.1

function duplicates(values: readonly (string | null)[]): string[] {
  const seen = new Set<string>()
  const twice = new Set<string>()
  for (const v of values) {
    if (v === null) continue
    if (seen.has(v)) twice.add(v)
    seen.add(v)
  }
  return [...twice]
}

/** กฎที่ schema ตรวจไม่ได้ เพราะต้องดูหลายจุดหรือหลายไฟล์พร้อมกัน */
export function validateData({ stations, candidates, vehicles, open, thailand, now }: Input): Report {
  const errors: string[] = []
  const warnings: string[] = []

  for (const id of duplicates(stations.map((s) => s.id))) errors.push(`stations: id ซ้ำ ${id}`)
  for (const id of duplicates(stations.map((s) => s.osmId))) errors.push(`stations: osmId ซ้ำ ${id}`)
  for (const id of duplicates(candidates.map((c) => c.id))) errors.push(`candidates: id ซ้ำ ${id}`)
  for (const id of duplicates(candidates.map((c) => c.osmId))) errors.push(`candidates: osmId ซ้ำ ${id}`)
  for (const id of duplicates(vehicles.map((v) => v.id))) errors.push(`vehicles: id ซ้ำ ${id}`)
  for (const id of duplicates(open.map((o) => o.id))) errors.push(`open: id ซ้ำ ${id}`)

  for (const [file, list] of [['stations', stations], ['candidates', candidates], ['open', open]] as const) {
    for (const p of list) {
      if (!insideRings([p.lng, p.lat], thailand)) errors.push(`${file}: ${p.id} พิกัดอยู่นอกประเทศไทย (สลับ lat กับ lng หรือไม่)`)
    }
  }

  for (const s of stations) {
    const supported = new Set(s.sources.flatMap((x) => x.supports))
    if (s.sources.some((x) => Date.parse(x.checkedAt) > now.getTime() + DAY_MS)) errors.push(`stations: ${s.id} วันที่ตรวจอยู่ในอนาคต`)
    if (s.access !== null && !supported.has('access')) errors.push(`stations: ${s.id} ไม่มีแหล่งยืนยันว่าใครใช้ได้`)
    if (!supported.has('coordinates')) errors.push(`stations: ${s.id} ไม่มีแหล่งยืนยันพิกัด`)
    if (s.chargers.length > 0 && !supported.has('chargers')) errors.push(`stations: ${s.id} ไม่มีแหล่งยืนยัน chargers`)
    if (s.status !== 'active' && !supported.has('status')) errors.push(`stations: ${s.id} เป็น ${s.status} แต่ไม่มีแหล่งยืนยัน status`)
  }

  stations.forEach((a, i) => {
    for (const b of stations.slice(i + 1)) {
      if (distanceKm([a.lng, a.lat], [b.lng, b.lat]) < NEAR_KM) warnings.push(`stations: ${a.id} กับ ${b.id} ห่างกันไม่ถึง 100 เมตร`)
    }
  })

  for (const c of candidates) {
    for (const s of stations) {
      if (c.id === s.id || (c.osmId !== null && c.osmId === s.osmId)) errors.push(`${c.id} อยู่ทั้งใน stations (${s.id}) และ candidates`)
      else if (distanceKm([c.lng, c.lat], [s.lng, s.lat]) < NEAR_KM) warnings.push(`candidates: ${c.id} ห่างจาก stations: ${s.id} ไม่ถึง 100 เมตร อาจเป็นจุดเดียวกัน`)
    }
  }
  return { errors, warnings }
}
