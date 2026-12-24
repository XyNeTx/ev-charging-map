import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'

type Props = {
  title: string
  /** เขียว = เรื่องเส้นทาง, น้ำเงิน = ข้อมูลและบริการ */
  tone?: 'sign' | 'info'
  onClose: () => void
  children: ReactNode
}

/** แผ่นเลื่อนขึ้นจากล่าง ใช้ <dialog> ของ browser ซึ่งกัก focus และคืน focus ให้ปุ่มเดิมเอง */
export function Sheet({ title, tone = 'sign', onClose, children }: Props) {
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
      className="sheet fixed inset-x-0 top-auto bottom-0 mx-auto flex h-[92dvh] max-h-none w-full max-w-[37.5rem] flex-col overflow-hidden rounded-t-panel bg-surface text-ink lg:mr-0 lg:ml-26 lg:max-w-[420px]"
    >
      <header className={`flex items-center justify-between gap-3 py-3 pr-3 pl-5 text-surface [--focus:var(--color-surface)] ${tone === 'info' ? 'bg-info' : 'bg-sign'}`}>
        <h2 id={titleId} className="text-title font-semibold">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="ปิด" className="button-round">
          <X aria-hidden size={20} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-7">{children}</div>
    </dialog>
  )
}
