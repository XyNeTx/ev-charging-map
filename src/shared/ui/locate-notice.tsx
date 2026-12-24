import type { LocateProblem } from '../browser/locate.ts'
import { Caution } from './caution.tsx'
import type { LocateState } from './use-locate.ts'

function reason(problem: LocateProblem): string {
  if (problem.kind === 'inaccurate') return `ตำแหน่งคลาดได้ถึง ${Math.round(problem.accuracyM).toLocaleString('th-TH')} ม. จึงยังไม่นำไปคำนวณ ลองในที่โล่ง ถ้าใช้ iPhone ให้เปิด "ตำแหน่งที่แม่นยำ"`
  if (problem.kind === 'denied') return 'เบราว์เซอร์ไม่ให้ใช้ตำแหน่ง เปิดสิทธิ์ตำแหน่งให้เว็บนี้ในการตั้งค่าก่อน'
  if (problem.kind === 'timeout') return 'หาตำแหน่งนานเกินไป ลองในที่โล่ง'
  if (problem.kind === 'old') return 'ได้ตำแหน่งที่เก่ากว่า 1 นาที จึงยังไม่นำไปคำนวณ'
  return 'เครื่องหาตำแหน่งไม่ได้ เช็กว่าเปิดบริการตำแหน่งแล้ว'
}

type Props = {
  state: LocateState
  onRetry: () => void
  /** null = มีปุ่มเลือกบนแผนที่อยู่แล้ว หรือไม่มีแผนที่ */
  onPickOnMap: (() => void) | null
}

export function LocateNotice({ state, onRetry, onPickOnMap }: Props) {
  if (state.status === 'idle') return null
  if (state.status === 'busy') return <output className="block rounded-control bg-ground px-3 py-2">กำลังหาตำแหน่ง ถ้าเบราว์เซอร์ถาม ให้กดอนุญาต</output>
  return (
    <Caution alert>
      <p>{reason(state.problem)}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={onRetry} className="button-soft flex-1">
          ลองใหม่
        </button>
        {onPickOnMap && (
          <button type="button" onClick={onPickOnMap} className="button-soft flex-1">
            เลือกบนแผนที่
          </button>
        )}
      </div>
    </Caution>
  )
}

export const LocatePrivacy = () => <p className="text-note text-muted">ส่งตำแหน่งนี้ให้ OSRM หาเส้นทาง และ Open-Meteo หาความสูง ซึ่งอาจเก็บ log ของตัวเอง เว็บนี้ไม่เก็บไว้</p>
