import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { leave } from './leave.ts'
import { useDrag } from './use-drag.ts'

/** ลากหัวแผ่นลงเกินนี้ = ปิด */
const CLOSE_PX = 90
const LEAVE_MS = 200
/** ฉากมืดของ <dialog> หายไปพร้อมการปิด ใช้เงาสีเดียวกับ .sheet::backdrop แทน */
const shade = (alpha: number) => `0 0 0 100vmax rgb(23 25 28 / ${alpha})`

type Props = {
  title: string
  /** เขียว = เรื่องเส้นทาง, น้ำเงิน = ข้อมูลและบริการ */
  tone?: 'sign' | 'info'
  /** เปิดมาแล้วพิมพ์ได้เลย แผ่นต้องอยู่เหนือแป้นพิมพ์เสมอ */
  typing?: boolean
  onClose: () => void
  children: ReactNode
}

/**
 * แป้นพิมพ์ของมือถือไม่ย่อหน้าเว็บ แค่บังส่วนล่าง และ iPhone เลื่อนหน้าเองด้วย
 * จึงบอก CSS ว่าตอนนี้มองเห็นตั้งแต่ตรงไหนและสูงเท่าไร
 */
function followVisibleArea(dialog: HTMLElement): () => void {
  const view = window.visualViewport
  if (!view) return () => undefined
  const follow = () => {
    // ผู้ใช้ซูมหน้าอยู่ ไม่ใช่แป้นพิมพ์
    if (view.scale > 1.01) return
    dialog.style.setProperty('--visible-top', `${view.offsetTop}px`)
    dialog.style.setProperty('--visible-height', `${view.height}px`)
  }
  follow()
  view.addEventListener('resize', follow)
  view.addEventListener('scroll', follow)
  return () => {
    view.removeEventListener('resize', follow)
    view.removeEventListener('scroll', follow)
  }
}

/** แผ่นเลื่อนขึ้นจากล่าง ใช้ <dialog> ของ browser ซึ่งกัก focus และคืน focus ให้ปุ่มเดิมเอง */
export function Sheet({ title, tone = 'sign', typing = false, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const move = (down: number, following: boolean) => {
    if (!ref.current) return
    // ตามนิ้วทันที ปล่อยแล้วจึงเลื่อนกลับนุ่มๆ
    ref.current.style.transition = following ? 'none' : ''
    ref.current.style.translate = `0 ${Math.max(0, down)}px`
  }
  const { handlers } = useDrag({
    onMove: (down) => move(down, true),
    onEnd: (down) => {
      if (down !== null && down > CLOSE_PX) onClose()
      else move(0, false)
    },
  })
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return undefined
    dialog.showModal()
    const unfollow = typing ? followVisibleArea(dialog) : undefined
    return () => {
      unfollow?.()
      dialog.close()
      leave(
        dialog,
        [
          { translate: dialog.style.translate || '0 0', boxShadow: shade(0.6) },
          { translate: '0 100%', boxShadow: shade(0) },
        ],
        LEAVE_MS,
      )
    }
  }, [typing])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className={`sheet ${typing ? 'sheet-typing' : 'top-auto bottom-0 h-[92dvh]'} fixed inset-x-0 z-20 mx-auto flex max-h-none w-full max-w-[37.5rem] flex-col overflow-hidden rounded-t-panel bg-surface text-ink lg:mr-0 lg:ml-26 lg:max-w-[420px]`}
    >
      <header {...handlers} className={`relative flex touch-none items-center justify-between gap-3 pt-3.5 pb-2 pr-3 pl-4 lg:pt-2 text-surface select-none [--focus:var(--color-surface)] ${tone === 'info' ? 'bg-info' : 'bg-sign'}`}>
        <span aria-hidden className="grip absolute inset-x-0 top-1 lg:hidden" />
        <h2 id={titleId} className="text-title font-semibold">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="ปิด" className="button-round">
          <X aria-hidden size={20} />
        </button>
      </header>
      {/* relative: ช่องติ๊กที่ซ่อนไว้ต้องเลื่อนไปกับเนื้อหา ไม่งั้นกด Tab แล้วทั้งแผ่นเลื่อนหนี */}
      <div className="relative min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-7">{children}</div>
    </dialog>
  )
}

/** ปุ่มหลักติดล่างแผ่น ต้องเป็นลูกตัวสุดท้ายของเนื้อหา */
export const SheetFooter = ({ children }: { children: ReactNode }) => <div className="sticky -bottom-7 -mx-4 -mb-7 grid gap-1 bg-linear-to-t from-surface from-85% px-4 pt-4 pb-5">{children}</div>
