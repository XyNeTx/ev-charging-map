import { LocateFixed } from 'lucide-react'
import { useState } from 'react'
import type { Locate, Located } from '../../../shared/browser/locate.ts'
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
export function ReplanSheet({ names, round, startPercent: planned, reserve, locate, onReplan, onPickOnMap, onClose }: Props) {
  const [startPercent, setStartPercent] = useState(planned)
  const [back, setBack] = useState(false)
  const ask = { startPercent, back }
  const { state, start } = useLocate(locate, (located) => onReplan(located, ask))
  return (
    <Sheet title="วางแผนใหม่จากตรงนี้" onClose={onClose}>
      <div className="grid gap-5">
        <StartPercentSlider value={startPercent} reserve={reserve} onChange={setStartPercent} />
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
          <button type="button" onClick={start} disabled={state.status === 'busy'} className="button-main mb-1.5">
            <LocateFixed aria-hidden size={24} />
            {`จัดแผนใหม่ แบต ${startPercent}%`}
          </button>
          <LocateNotice state={state} onRetry={start} onPickOnMap={onPickOnMap && (() => onPickOnMap(ask))} />
          <LocatePrivacy />
          <p className="text-note text-muted">จุดแวะที่คุณเลือกไว้จะถูกจัดใหม่ทั้งหมด</p>
        </div>
      </div>
    </Sheet>
  )
}
