import { useEffect } from 'react'

const SHOW_MS = 5000

type Props = { message: string; onUndo: () => void; onExpire: () => void }

/** ใส่ key ใหม่ทุกครั้งที่แผนเปลี่ยน เพื่อเริ่มนับเวลาใหม่ */
export function UndoToast({ message, onUndo, onExpire }: Props) {
  useEffect(() => {
    const timer = setTimeout(onExpire, SHOW_MS)
    return () => clearTimeout(timer)
  }, [onExpire])
  return (
    <div className="toast fixed inset-x-3 bottom-4 z-10 mx-auto flex max-w-[36rem] items-center gap-3 rounded-[0.875rem] border-3 border-ink bg-unsure py-1.5 pr-2 pl-4 font-medium text-surface shadow-xl lg:right-auto lg:mx-0 lg:w-[396px]">
      <output className="min-w-0 flex-1 leading-snug">{message}</output>
      <button type="button" onClick={onUndo} className="min-h-11 shrink-0 rounded-lg bg-ink px-4">
        เลิกทำ
      </button>
    </div>
  )
}
