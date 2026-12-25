import { Trash2 } from 'lucide-react'
import { Caution } from '../../../shared/ui/caution.tsx'
import { dateText } from '../../stations/ui/labels.ts'
import { MAX_SAVED_PLANS, type SavedPlan } from '../application/saved-plan.ts'
import type { KeepState } from './use-saved-plans.ts'

const nameOf = ({ form: { from, to, round } }: SavedPlan) => `${from.name} ไป ${to.name}${round ? ' แล้วกลับ' : ''}`

type ListProps = { plans: readonly SavedPlan[]; state: KeepState; onOpen: (plan: SavedPlan) => void; onRemove: (plan: SavedPlan) => void }

export function SavedList({ plans, state, onOpen, onRemove }: ListProps) {
  return (
    <section>
      <h2 className="mb-2 font-semibold">{`แผนที่เก็บไว้ (${plans.length} จาก ${MAX_SAVED_PLANS})`}</h2>
      {state === 'remove-failed' && <Caution alert>ลบแผนไม่ได้ ลองใหม่อีกครั้ง</Caution>}
      <ul className="grid gap-2">
        {plans.map((plan) => (
          <li key={plan.id} className="flex items-center gap-2">
            <button type="button" onClick={() => onOpen(plan)} className="button-soft min-w-0 flex-1 flex-col items-start! gap-0! text-left">
              <span className="font-medium">{nameOf(plan)}</span>
              <span className="text-note text-muted">{`${plan.stops.length === 0 ? 'ไม่แวะชาร์จ' : `แวะ ${plan.stops.length} จุด`} เก็บเมื่อ ${dateText(new Date(plan.savedAt))}`}</span>
            </button>
            <button type="button" aria-label={`ลบแผน ${nameOf(plan)}`} onClick={() => onRemove(plan)} className="button-soft shrink-0">
              <Trash2 aria-hidden size={20} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

type KeepProps = {
  /** แผนที่เก็บไว้ของทริปนี้ */
  saved: SavedPlan | null
  /** ที่เก็บไว้ตรงกับที่เห็นอยู่ */
  same: boolean
  full: boolean
  state: KeepState
  pageKept: boolean | null
  /** ต้นทางหรือปลายทางมาจาก GPS */
  gps: boolean
  onKeep: () => void
}

export function KeepPlan({ saved, same, full, state, pageKept, gps, onKeep }: KeepProps) {
  if (saved && same && state !== 'keep-failed') {
    const when = `เก็บเมื่อ ${dateText(new Date(saved.savedAt))}`
    return (
      <output className="rounded-control bg-surface px-3 py-2 text-note">
        {pageKept === null ? `${when} กำลังเตรียมให้เปิดได้ตอนไม่มีเน็ต` : pageKept ? `พร้อมใช้ตอนไม่มีเน็ต ${when}` : 'เก็บแผนแล้ว แต่ยังเปิดตอนไม่มีเน็ตไม่ได้ ปิดหน้านี้แล้วเปิดใหม่ตอนมีเน็ตอีกครั้ง'}
      </output>
    )
  }
  if (full && !saved) return <p className="rounded-control bg-surface px-3 py-2 text-note">{`เก็บแผนไว้ครบ ${MAX_SAVED_PLANS} แผนแล้ว ลบแผนเก่าในหน้าวางแผนก่อนจึงจะเก็บแผนนี้ได้`}</p>
  return (
    <div className="grid gap-2 rounded-control bg-surface px-3 py-2 text-note">
      {state === 'keep-failed' && <Caution alert>เก็บแผนไม่ได้ ที่เก็บในเครื่องอาจเต็มหรือ browser ปิดไว้</Caution>}
      <button type="button" disabled={state === 'busy'} onClick={onKeep} className="button-soft justify-self-start disabled:opacity-60">
        {state === 'busy' ? 'กำลังเก็บ' : saved ? 'เก็บแผนที่แก้ทับของเดิม' : 'เก็บไว้ดูตอนไม่มีเน็ต'}
      </button>
      <p>{`เก็บ${gps ? 'ตำแหน่ง GPS ' : ''}ต้นทางและปลายทางไว้ในเครื่องนี้ด้วย ใครใช้เครื่องนี้ก็เปิดดูได้`}</p>
    </div>
  )
}
