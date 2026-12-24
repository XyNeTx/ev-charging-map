import { LocateFixed } from 'lucide-react'
import { useState } from 'react'
import type { Locate, Located } from '../../../shared/browser/locate.ts'
import { Caution } from '../../../shared/ui/caution.tsx'
import { LocateNotice, LocatePrivacy } from '../../../shared/ui/locate-notice.tsx'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { useLocate } from '../../../shared/ui/use-locate.ts'
import { StartPercentSlider } from './trip-fields.tsx'

export type ReplanAsk = {
  startPercent: number
  /** กำลังขับกลับต้นทางเดิม */
  back: boolean
}

type Props = {
  names: { from: string; to: string }
  round: boolean
  startPercent: number
  reserve: number
  locate: Locate
  onReplan: (located: Located, ask: ReplanAsk) => void
  onPickOnMap: ((ask: ReplanAsk) => void) | null
  onClose: () => void
}

/** ระหว่างทาง: จัดแผนใหม่จากตำแหน่งและแบตตอนนี้ */
export function ReplanSheet({ names, round, startPercent: last, reserve, locate, onReplan, onPickOnMap, onClose }: Props) {
  const [startPercent, setStartPercent] = useState(last)
  /** เลขที่ตั้งมาให้เป็นของเก่า ต้องให้คนขับบอกแบตตอนนี้เองก่อน ไม่งั้นแผนจะคิดว่าแบตมากกว่าจริง */
  const [told, setTold] = useState(false)
  const [back, setBack] = useState(false)
  const ask = { startPercent, back }
  const { state, start } = useLocate(locate, (located) => onReplan(located, ask))
  return (
    <Sheet title="วางแผนใหม่จากตรงนี้" onClose={onClose}>
      <div className="grid gap-5">
        <StartPercentSlider value={startPercent} reserve={reserve} onChange={(value) => { setStartPercent(value); setTold(true) }} />
        {!told && <Caution>{`ตั้งแบตให้ตรงกับหน้าปัดรถก่อน ${last}% เป็นเลขเดิม`}</Caution>}
        {round && (
          <fieldset>
            <legend className="mb-2 text-lead font-semibold">ตอนนี้กำลังไปไหน</legend>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2.5">
              {[
                { label: `ไป${names.to}`, value: false },
                { label: `กลับ${names.from}`, value: true },
              ].map(({ label, value }) => (
                <label key={label} className="flex min-h-15 cursor-pointer items-center rounded-control bg-ground px-3 py-2 font-semibold has-checked:bg-sign has-checked:text-surface has-focus-visible:outline-4 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
                  <input type="radio" name="heading" checked={back === value} onChange={() => setBack(value)} className="sr-only" />
                  {label}
                </label>
              ))}
            </div>
            {!back && <p className="mt-2 text-note text-muted">แผนใหม่มีเฉพาะขาไป ถึงแล้วค่อยวางแผนขากลับอีกครั้ง</p>}
          </fieldset>
        )}
        <div className="grid gap-3">
          <button type="button" onClick={start} disabled={!told || state.status === 'busy'} className="button-main mb-1.5 disabled:opacity-50">
            <LocateFixed aria-hidden size={24} />
            {told ? `จัดแผนใหม่ แบต ${startPercent}%` : 'ตั้งแบตตอนนี้ก่อน'}
          </button>
          <LocateNotice state={state} onRetry={start} onPickOnMap={onPickOnMap && told ? () => onPickOnMap(ask) : null} />
          <LocatePrivacy />
          <p className="text-note text-muted">จุดแวะที่คุณเลือกไว้จะถูกจัดใหม่ทั้งหมด</p>
        </div>
      </div>
    </Sheet>
  )
}
