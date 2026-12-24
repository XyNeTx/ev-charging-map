// เติมเวลาเปิดและจุดใหม่จากแผนที่ที่ PEA เผยแพร่ ลง DB รันเอง ไม่อยู่ใน check หรือ CI
import { nearestArea } from '../src/features/places/domain/area.ts'
import { placesFileSchema } from '../src/features/places/domain/schema.ts'
import { applyPeaMap, parsePeaMap, withoutHeld } from '../src/features/stations/infrastructure/pea-map.ts'
import { dateTime } from '../src/shared/schema-fields.ts'
import { readJson } from './read-json.ts'
import { openStations } from './station-store.ts'

const KML = 'https://www.google.com/maps/d/kml?mid=1HGW0AWNfy1UmC82D3A8S6YqlQ7VfoTRz&forcekml=1'
/** น้อยกว่านี้ถือว่าต้นทางมีปัญหา */
const MIN_ROWS = 360
const TIMEOUT_MS = 60_000

/** วันที่ PEA อัปเดตแผนที่ ใช้เป็นวันที่ของหลักฐาน แผนที่ใหม่กว่านี้ให้ส่ง --pea-date */
const PEA_MAP_DATE = '2026-02-11'

export async function importPea(mapDate = PEA_MAP_DATE): Promise<void> {
  const checkedAt = dateTime.parse(`${mapDate}T00:00:00+07:00`)
  const [db, places, response] = await Promise.all([openStations(), readJson('data/places.json', placesFileSchema), fetch(KML, { signal: AbortSignal.timeout(TIMEOUT_MS) })])
  const { checked: stations, candidates } = db.sets
  if (!response.ok) throw new Error(`โหลดแผนที่ PEA ไม่สำเร็จ: ${response.status}`)
  const rows = parsePeaMap(await response.text())
  if (rows.length < MIN_ROWS) throw new Error(`ได้แค่ ${rows.length} แถว ไม่เขียนทับข้อมูลเดิม`)

  const result = applyPeaMap(stations, rows, checkedAt)
  const { stations: out, conflicts } = withoutHeld(result, candidates)
  await db.save({ checked: out })

  const added = out.filter((s) => result.added.includes(s.id))
  console.log(`แผนที่ PEA ${rows.length} แถว เติมเวลาเปิด ${result.stations.filter((s, i) => i < stations.length && s !== stations[i]).length} จุด`)
  console.log(`added ${added.length}:\n${added.map((s) => `  ${s.id} ${s.name} | ${s.placeName ?? ''}`).join('\n')}`)
  console.log(`missing ${result.missing.length}:\n${result.missing.map((id) => `  ${id}`).join('\n')}`)
  console.log(`ห่าง 150-300 ม. ไม่จับคู่และไม่เพิ่ม ${result.unsure.length}:\n${result.unsure.map((n) => `  ${n}`).join('\n')}`)
  console.log(`เวลาขัดกัน ไม่ใส่ ${conflicts.length}:\n${conflicts.map((c) => `  ${c}`).join('\n')}`)
  for (const s of added) {
    const { province } = nearestArea(places, [s.lng, s.lat])
    if (!s.placeName?.includes(province.replace(/^กรุงเทพมหานคร$/, 'กรุงเทพ'))) console.warn(`ตรวจพิกัด ${s.id} อยู่แถว ${province} แต่ที่อยู่คือ ${s.placeName ?? 'ไม่มี'}`)
  }
}
