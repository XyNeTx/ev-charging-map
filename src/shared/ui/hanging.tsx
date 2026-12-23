import { useEffect, useRef, type ReactNode } from 'react'
import { useReducedMotion } from './use-media.ts'

const SWING = ['rotate(2.6deg)', 'rotate(-1.8deg)', 'rotate(0.8deg)', 'none'].map((transform) => ({ transform }))

/** ป้ายแขวนใต้คาน แกว่งทุกครั้งที่ swing เปลี่ยน โดยไม่สร้าง element ใหม่ เพื่อไม่ให้ focus หาย */
export function Hanging({ swing, className, children }: { swing: string; className: string; children: ReactNode }) {
  const board = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (reduced) return undefined
    const animation = board.current?.animate(SWING, { duration: 1300, easing: 'ease-in-out', id: swing })
    return () => animation?.cancel()
  }, [swing, reduced])
  return (
    <div ref={board} className="hanging mx-4">
      <div className={`sign ${className}`}>{children}</div>
    </div>
  )
}
