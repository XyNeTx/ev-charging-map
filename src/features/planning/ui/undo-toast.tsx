import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { leave } from '../../../shared/ui/leave.ts'

const SHOW_MS = 5000

type Props = { message: string; onUndo: () => void; onExpire: () => void }

/** ใส่ key ใหม่ทุกครั้งที่แผนเปลี่ยน เพื่อเริ่มนับเวลาใหม่ */
export function UndoToast({ message, onUndo, onExpire }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const toast = ref.current
    return () => {
      if (toast) leave(toast, [{ translate: '0 0', opacity: 1 }, { translate: '0 100%', opacity: 0 }], 180)
    }
  }, [])
  /** กำลังชี้หรือ focus อยู่ ปุ่มต้องไม่หายไปก่อนกด */
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held) return undefined
    const timer = setTimeout(onExpire, SHOW_MS)
    return () => clearTimeout(timer)
  }, [onExpire, held])
  return (
    <div ref={ref} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} className="toast fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 mx-auto flex max-w-[36rem] items-center gap-3 rounded-[0.875rem] border-[1.5px] border-ink bg-unsure py-1.5 pr-2 pl-4 font-medium text-surface shadow-xl lg:right-auto lg:bottom-4 lg:mx-0 lg:ml-26 lg:w-[396px]">
      <output className="min-w-0 flex-1 leading-snug">{message}</output>
      <button type="button" onClick={onUndo} className="min-h-11 shrink-0 rounded-lg bg-ink px-4">
        เลิกทำ
      </button>
    </div>
  )
}
