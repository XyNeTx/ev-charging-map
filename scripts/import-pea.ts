// เติมเวลาเปิดและจุดใหม่จากแผนที่ที่ PEA เผยแพร่ ลง data/stations.json รันเอง ไม่อยู่ใน check หรือ CI
//   npm run import:pea
// รันแล้วตามด้วย npm run import:nearby
import { readFile, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { nearestArea } from '../src/features/places/domain/area.ts'
import { placesFileSchema } from '../src/features/places/domain/schema.ts'
import { candidateSchema, stationSchema } from '../src/features/stations/domain/schema.ts'
import { applyPeaMap, parsePeaMap } from '../src/features/stations/infrastructure/pea-map.ts'
import { readJson } from './read-json.ts'

const KML = 'https://www.google.com/maps/d/kml?mid=1HGW0AWNfy1UmC82D3A8S6YqlQ7VfoTRz&forcekml=1'
/** น้อยกว่านี้ถือว่าต้นทางมีปัญหา */
const MIN_ROWS = 360
const FILE = new URL('../data/stations.json', import.meta.url)

const [stations, candidates, places, response, file] = await Promise.all([
  readJson('data/stations.json', z.array(stationSchema)),
  readJson('data/candidates.json', z.array(candidateSchema)),
  readJson('data/places.json', placesFileSchema),
  fetch(KML),
  readFile(FILE, 'utf8'),
])
if (!response.ok) throw new Error(`โหลดแผนที่ PEA ไม่สำเร็จ: ${response.status}`)
const rows = parsePeaMap(await response.text())
if (rows.length < MIN_ROWS) throw new Error(`ได้แค่ ${rows.length} แถว ไม่เขียนทับไฟล์เดิม`)
/** หนึ่งจุดต่อบรรทัด บรรทัดที่ไม่เปลี่ยนคงไว้ตามเดิม */
const lines = file.trim().split('\n').slice(1, -1).map((l) => l.replace(/,$/, ''))
if (lines.length !== stations.length) throw new Error('data/stations.json ไม่ได้เป็นหนึ่งจุดต่อบรรทัด')

const result = applyPeaMap(stations, rows, '2026-02-11T00:00:00+07:00')
// จุดที่ย้ายไป candidates แล้วไม่เพิ่มกลับมา
const held = new Set(candidates.map((c) => c.id))
const out = result.stations.filter((s) => !held.has(s.id))
z.array(stationSchema).parse(out)
const line = (s: (typeof out)[number]) => lines[stations.indexOf(s)] ?? JSON.stringify(s)
await writeFile(FILE, `[\n${out.map(line).join(',\n')}\n]\n`)

const added = out.filter((s) => result.added.includes(s.id))
console.log(`แผนที่ PEA ${rows.length} แถว เติมเวลาเปิด ${result.stations.filter((s, i) => i < stations.length && s !== stations[i]).length} จุด`)
console.log(`added ${added.length}:\n${added.map((s) => `  ${s.id} ${s.name} | ${s.placeName ?? ''}`).join('\n')}`)
console.log(`missing ${result.missing.length}:\n${result.missing.map((id) => `  ${id}`).join('\n')}`)
console.log(`ห่าง 150-300 ม. ไม่จับคู่และไม่เพิ่ม ${result.unsure.length}:\n${result.unsure.map((n) => `  ${n}`).join('\n')}`)
const conflicts = result.conflicts.filter((c) => !held.has(c.split(':')[0] ?? ''))
console.log(`เวลาขัดกัน ไม่ใส่ ${conflicts.length}:\n${conflicts.map((c) => `  ${c}`).join('\n')}`)
for (const s of added) {
  const { province } = nearestArea(places, [s.lng, s.lat])
  if (!s.placeName?.includes(province.replace(/^กรุงเทพมหานคร$/, 'กรุงเทพ'))) console.warn(`ตรวจพิกัด ${s.id} อยู่แถว ${province} แต่ที่อยู่คือ ${s.placeName ?? 'ไม่มี'}`)
}
