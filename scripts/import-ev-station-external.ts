// นำเข้าจุดชาร์จลง DB รันเอง ไม่อยู่ใน check หรือ CI แล้วตามด้วย npm run import:nearby
//   npm run import:ev-station-external                          ดึงจากเว็บทุกแหล่ง
//   npm run import:ev-station-external -- osm feed               เฉพาะแหล่งที่ระบุ (osm, open, pea, feed)
//   npm run import:ev-station-external -- จุดใหม่.csv --dry-run   ไฟล์ .json หรือ .csv ดู docs/ev-station-external.md
//   npm run import:ev-station-external -- osm --osm-raw raw.json  ใช้ไฟล์ที่ export จาก overpass-turbo.eu แทนการเรียก Overpass
//   npm run import:ev-station-external -- pea --pea-date 2026-05-01  เมื่อ PEA อัปเดตแผนที่ ใส่วันที่ของแผนที่
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { importExternal } from '../src/features/stations/application/save-sets.ts'
import { parseExternal } from '../src/features/stations/infrastructure/external-file.ts'
import { importFeed } from './import-feed.ts'
import { importOpen } from './import-open.ts'
import { importOsm } from './import-osm.ts'
import { importPea } from './import-pea.ts'
import { stationStore } from './station-store.ts'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'dry-run': { type: 'boolean', default: false }, 'osm-raw': { type: 'string' }, 'pea-date': { type: 'string' } } })
const dryRun = values['dry-run']

const SOURCES = new Map<string, () => Promise<void>>([
  ['pea', () => importPea(values['pea-date'])],
  ['osm', () => importOsm(values['osm-raw'])],
  ['open', importOpen],
  ['feed', importFeed],
])

async function importFile(path: string): Promise<void> {
  const inputs = parseExternal(await readFile(path, 'utf8'), path.endsWith('.csv') ? 'csv' : 'json')
  const { store, thailand } = await stationStore()
  const r = await importExternal(store, inputs, thailand, new Date(), dryRun)
  console.log(`${dryRun ? 'ลองเท่านั้น ยังไม่บันทึก ' : ''}เพิ่ม ${r.added.length} แก้ ${r.updated.length} เหมือนเดิม ${r.unchanged.length} มีอยู่แล้ว ${r.duplicates.length}`)
  for (const id of [...r.added, ...r.updated]) console.log(`  ${id}`)
  for (const l of r.lent) console.log(`  เติมหัวให้จุดเดิม ${l.name} = ${l.existing}`)
  for (const d of r.duplicates) console.log(`  มีอยู่แล้ว ${d.name} = ${d.existing}`)
}

const jobs = (positionals.length > 0 ? positionals : [...SOURCES.keys()]).map((name) => {
  const isFile = /\.(json|csv)$/.test(name)
  const run = SOURCES.get(name) ?? (isFile ? () => importFile(name) : undefined)
  if (!run) throw new Error(`ไม่รู้จัก ${name} ใช้ ${[...SOURCES.keys()].join(', ')} หรือไฟล์ .json .csv`)
  if (dryRun && !isFile) throw new Error('--dry-run ใช้ได้กับไฟล์เท่านั้น')
  return { name, run }
})
// ทีละแหล่ง เพราะเขียน DB เดียวกัน แหล่งที่ล้มไม่ทำให้แหล่งอื่นหยุด
for (const { name, run } of jobs) {
  try {
    await run()
  } catch (error) {
    console.error(`${name} ไม่สำเร็จ:`, error)
    process.exitCode = 1
  }
}
