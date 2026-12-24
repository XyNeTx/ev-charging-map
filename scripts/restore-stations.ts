// ย้อนข้อมูลจุดชาร์จใน DB ทีละชุด รันเอง ไม่อยู่ใน check หรือ CI
//   npm run stations:restore          ดูรุ่นที่เก็บไว้
//   npm run stations:restore -- 123   บันทึกรุ่น 123 เป็นรุ่นล่าสุดของชุดนั้น ชุดอื่นไม่เปลี่ยน
import { restoreSet } from '../src/features/stations/application/save-sets.ts'
import { stationStore } from './station-store.ts'

const { store, thailand } = await stationStore()
const [asked] = process.argv.slice(2)
if (asked === undefined) {
  const seen = new Set<string>()
  for (const { id, name, savedAt } of await store.history()) {
    console.log(`${id}\t${name}\t${savedAt.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}${seen.has(name) ? '' : '\tใช้อยู่'}`)
    seen.add(name)
  }
} else {
  const id = Number(asked)
  if (!Number.isSafeInteger(id)) throw new Error(`รุ่นต้องเป็นตัวเลข ไม่ใช่ ${asked}`)
  console.log(`ย้อนชุด ${await restoreSet(store, id, thailand, new Date())} เป็นรุ่น ${id} แล้ว เว็บใช้ข้อมูลนี้ภายใน 1 ชั่วโมงเศษ`)
}
