import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'

type Props = { title: string; onClose: () => void; children: ReactNode }

/** แผ่นเลื่อนขึ้นจากล่าง ใช้ <dialog> ของ browser ซึ่งกัก focus และคืน focus ให้ปุ่มเดิมเอง */
export function Sheet({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="sheet fixed inset-x-0 top-auto bottom-0 mx-auto flex h-[92dvh] max-h-none w-full max-w-[37.5rem] flex-col lg:mx-0 lg:max-w-[420px] rounded-t-panel bg-surface text-ink"
    >
      <header className="flex items-center justify-between gap-3 px-5 pt-5 pb-1">
        <h2 id={titleId} className="text-title font-light">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="ปิด" className="button-soft -mr-2 grid size-11 shrink-0 place-items-center rounded-full">
          <X aria-hidden size={20} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-5">{children}</div>
    </dialog>
  )
}
