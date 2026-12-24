import { useCallback, useEffect, useRef, useState } from 'react'

const depthOf = (state: unknown) => (typeof state === 'object' && state !== null && 'depth' in state && typeof state.depth === 'number' ? state.depth : 0)

const pushAll = (count: number) => {
  for (let depth = 1; depth <= count; depth++) window.history.pushState({ depth }, '')
}

/**
 * หน้าหรือแผ่นที่เปิดซ้อนกัน ปุ่ม back ของเครื่องปิดอันบนสุด โดยไม่เปลี่ยน URL
 * ปิดทุกทางผ่าน history เพื่อให้จำนวนครั้งที่กด back ตรงกับจำนวนที่ซ้อนอยู่
 * แต่ละรายการใน history จำความลึกไว้ เพราะย้อนหลายขั้นในครั้งเดียว browser แจ้ง popstate ครั้งเดียว
 */
export function useOverlay<T>() {
  const [stack, setStack] = useState<readonly T[]>([])
  const depth = stack.length
  /** ชุดที่รอแสดงแทน หลังย้อน history ถึงต้น */
  const next = useRef<readonly T[] | null>(null)
  useEffect(() => {
    // reload ตอนมีแผ่นเปิดอยู่ history ยังจำความลึกเดิม แต่หน้าเริ่มใหม่จากไม่มีแผ่น
    window.history.replaceState({ depth: 0 }, '')
    const pop = (e: PopStateEvent) => {
      const waiting = next.current
      next.current = null
      if (waiting) pushAll(waiting.length)
      setStack((s) => waiting ?? s.slice(0, depthOf(e.state)))
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  const open = useCallback(
    (overlay: T) => {
      window.history.pushState({ depth: depth + 1 }, '')
      setStack((s) => [...s, overlay])
    },
    [depth],
  )
  const close = useCallback(() => window.history.back(), [])
  /** ปิดจนเหลือ keep อันล่างสุด */
  const closeTo = useCallback(
    (keep: number) => {
      // go(0) คือโหลดหน้าใหม่
      if (keep < depth) window.history.go(keep - depth)
    },
    [depth],
  )
  /** เปลี่ยนอันบนสุดโดยไม่เพิ่มจำนวนครั้งที่ต้องกด back */
  const replace = useCallback((overlay: T) => setStack((s) => [...s.slice(0, -1), overlay]), [])
  /** เปลี่ยนทั้งชุด กด back จากชุดใหม่แล้วไล่กลับไปจนถึงหน้าแรก ไม่ใช่ชุดเดิม */
  const show = useCallback(
    (overlays: readonly T[]) => {
      if (depth === 0) {
        pushAll(overlays.length)
        setStack(overlays)
      } else {
        next.current = overlays
        window.history.go(-depth)
      }
    },
    [depth],
  )
  return { stack, open, close, closeTo, replace, show }
}
