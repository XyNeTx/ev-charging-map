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
    <div className="toast fixed inset-x-4 bottom-4 z-10 mx-auto flex max-w-[35rem] items-center lg:right-auto lg:mx-0 lg:w-[388px] gap-3 rounded-control bg-ink py-2 pr-2 pl-4 text-surface">
      <output className="flex-1">{message}</output>
      <button type="button" onClick={onUndo} className="min-h-11 shrink-0 rounded-control px-4 font-medium underline focus-visible:outline-surface">
        เลิกทำ
      </button>
    </div>
  )
}
