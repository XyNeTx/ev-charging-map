import type { LngLat } from '../../../shared/geo/distance.ts'
import { addExternal, type ExternalInput, type ExternalResult } from '../domain/external.ts'
import { stationSetsSchema, type StationHistory, type StationSets, type StationStore, type StoredSets } from '../domain/sets.ts'
import { validateData, type Report } from '../domain/validate.ts'

type Thailand = readonly (readonly LngLat[])[]

/** ข้อความนี้ให้ผู้ส่งข้อมูลอ่านได้ invalid = ข้อมูลผิด conflict = มีคนบันทึกก่อน */
export class SaveRefused extends Error {
  readonly reason: 'invalid' | 'conflict'
  constructor(reason: SaveRefused['reason'], message: string) {
    super(message)
    this.name = 'SaveRefused'
    this.reason = reason
  }
}

export const checkSets = ({ checked, candidates, open, external }: StationSets, thailand: Thailand, now: Date): Report =>
  validateData({ stations: checked, candidates, vehicles: [], open: [...open.stations, ...external], thailand, now })

function verify(sets: StationSets, changes: Partial<StationSets>, thailand: Thailand, now: Date): void {
  const { errors } = checkSets(stationSetsSchema.parse({ ...sets, ...changes }), thailand, now)
  if (errors.length > 0) throw new SaveRefused('invalid', `ไม่บันทึก ข้อมูลผิด ${errors.length} ข้อ\n${errors.join('\n')}`)
}

/** ตรวจทั้งชุดก่อนเขียน มีข้อผิดแม้ข้อเดียวจะไม่เขียนอะไรเลย */
export async function saveSets(store: StationStore, { version, sets }: StoredSets, changes: Partial<StationSets>, thailand: Thailand, now: Date): Promise<void> {
  verify(sets, changes, thailand, now)
  if (!(await store.save(changes, version))) throw new SaveRefused('conflict', 'ไม่บันทึก มีการแก้ DB หลังจากที่อ่านมา ให้อ่านใหม่แล้วลองอีกครั้ง')
}

/** บันทึกรุ่นเก่าของชุดเดียวเป็นรุ่นล่าสุด ตรวจเหมือนการบันทึกอื่น เพราะรุ่นเก่าอาจขัดกับชุดอื่นตอนนี้ คืนชื่อชุด */
export async function restoreSet(store: StationStore & Pick<StationHistory, 'readOld'>, id: number, thailand: Thailand, now: Date): Promise<string> {
  const [stored, old] = await Promise.all([store.read(), store.readOld(id)])
  if (!old) throw new SaveRefused('invalid', `ไม่พบรุ่น ${id}`)
  await saveSets(store, stored, old, thailand, now)
  return Object.keys(old).join()
}

/** นำเข้าจุดภายนอก ใช้ทั้ง API และไฟล์ dryRun = ตรวจและบอกผลโดยไม่เขียน */
export async function importExternal(store: StationStore, inputs: readonly ExternalInput[], thailand: Thailand, now: Date, dryRun: boolean): Promise<ExternalResult> {
  const stored = await store.read()
  const { external, result } = addExternal(stored.sets, inputs, now)
  if (result.unknown.length > 0) throw new SaveRefused('invalid', `ไม่บันทึก ไม่พบ id: ${result.unknown.join(', ')} จุดใหม่ไม่ต้องใส่ id`)
  if (dryRun) verify(stored.sets, { external }, thailand, now)
  else if (result.added.length + result.updated.length > 0) await saveSets(store, stored, { external }, thailand, now)
  return result
}
