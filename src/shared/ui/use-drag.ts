import { useRef, type PointerEvent } from 'react'

/** ขยับน้อยกว่านี้คือการแตะ ไม่ใช่การลาก */
const TAP_PX = 6

type Drag = {
  /** ระยะที่ลากลงตอนนี้ */
  onMove?: (down: number) => void
  /** ปล่อยนิ้ว null = ถูกยกเลิก */
  onEnd: (down: number | null) => void
}

/** ลากขึ้นลงบนจอเล็ก element ต้องมี touch-none ไม่งั้น browser จะเลื่อนหน้าแทน */
export function useDrag({ onMove, onEnd }: Drag) {
  const from = useRef<number | null>(null)
  const dragging = useRef(false)
  function finish(down: number | null) {
    if (dragging.current) onEnd(down)
    from.current = null
  }
  return {
    /** การกดที่ตามหลังการลากไม่ใช่การแตะปุ่ม คีย์บอร์ดมี detail เป็น 0 จึงไม่โดนกัน */
    afterDrag: (detail: number) => dragging.current && detail > 0,
    handlers: {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        dragging.current = false
        from.current = e.isPrimary && e.button === 0 && !window.matchMedia('(min-width: 1024px)').matches ? e.clientY : null
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        if (from.current === null) return
        const down = e.clientY - from.current
        if (!dragging.current && Math.abs(down) < TAP_PX) return
        if (!dragging.current) e.currentTarget.setPointerCapture(e.pointerId)
        dragging.current = true
        onMove?.(down)
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => finish(from.current === null ? null : e.clientY - from.current),
      onPointerCancel: () => finish(null),
    },
  }
}
