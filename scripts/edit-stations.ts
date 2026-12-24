// แก้จุดที่ตรวจแล้วและจุดรอตรวจด้วยมือ
//   npm run stations:pull   อ่านจาก DB ลง .stations/stations.json (ไม่อยู่ใน git)
//   npm run stations:push   ตรวจ แสดงสิ่งที่เปลี่ยน แล้วบันทึกลง DB
import { mkdir, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { candidateSchema, stationSchema } from '../src/features/stations/domain/schema.ts'
import { readJson } from './read-json.ts'
import { openStations } from './station-store.ts'

const FILE = '.stations/stations.json'
const editSchema = z.strictObject({ version: z.int(), checked: z.array(stationSchema), candidates: z.array(candidateSchema) })

const lines = (list: readonly unknown[]) => `[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]`

function changes(name: string, before: readonly { id: string }[], after: readonly { id: string }[]): string[] {
  const old = new Map(before.map((s) => [s.id, s]))
  const now = new Set(after.map((s) => s.id))
  return [
    ...after.filter((s) => !old.has(s.id)).map((s) => `เพิ่ม ${name} ${s.id}`),
    ...after.filter((s) => old.has(s.id) && !isDeepStrictEqual(s, old.get(s.id))).map((s) => `แก้ ${name} ${s.id}`),
    ...before.filter((s) => !now.has(s.id)).map((s) => `ลบ ${name} ${s.id}`),
  ]
}

const db = await openStations()
if (process.argv[2] === 'pull') {
  await mkdir(new URL('../.stations/', import.meta.url), { recursive: true })
  await writeFile(new URL(`../${FILE}`, import.meta.url), `{"version":${db.version},"checked":${lines(db.sets.checked)},"candidates":${lines(db.sets.candidates)}}\n`)
  console.log(`${FILE}: ตรวจแล้ว ${db.sets.checked.length} จุด รอตรวจหรือตัดทิ้ง ${db.sets.candidates.length} จุด`)
} else {
  const { version, checked, candidates } = await readJson(FILE, editSchema)
  const changed = [...changes('checked', db.sets.checked, checked), ...changes('candidates', db.sets.candidates, candidates)]
  if (changed.length === 0) console.log('ไม่มีอะไรเปลี่ยน')
  else {
    await db.save({ checked, candidates }, version)
    console.log(`${changed.join('\n')}\nบันทึกแล้ว ก่อนแก้ครั้งต่อไปให้รัน npm run stations:pull ใหม่`)
  }
}
