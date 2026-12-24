import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'

type Props = {
  /** ต้องบอกสาระของสิ่งที่พับไว้ เช่น "ระหว่างรอชาร์จ 2 ที่" */
  title: ReactNode
  /** กางไว้ตั้งแต่แรก หลังจากนั้นเป็นไปตามที่ผู้ใช้กด */
  open?: boolean
  /** สร้างเนื้อหาเมื่อกาง ใช้กับแผนที่ที่ต้องรู้ขนาดจริงตอนเริ่ม */
  lazy?: boolean
  children: ReactNode
}

/** ข้อมูลรองที่พับไว้ในบรรทัดเดียว */
export function Fold({ title, open = false, lazy = false, children }: Props) {
  const [initial] = useState(open)
  const [shown, setShown] = useState(open)
  return (
    <details open={initial} onToggle={(e) => setShown(e.currentTarget.open)} className="fold border-t border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-1.5 font-medium">
        <span className="min-w-0">{title}</span>
        <ChevronDown aria-hidden size={18} className="fold-arrow shrink-0 text-muted" />
      </summary>
      {(!lazy || shown) && <div className="pb-3">{children}</div>}
    </details>
  )
}
