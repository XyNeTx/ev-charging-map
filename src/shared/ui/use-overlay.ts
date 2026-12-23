import { useCallback, useEffect, useState } from 'react'

/**
 * แผ่นที่เปิดซ้อนหน้า ปุ่ม back ของเครื่องปิดแผ่นบนสุด โดยไม่เปลี่ยน URL
 * ปิดทุกทางผ่าน history เพื่อให้จำนวนครั้งที่กด back ตรงกับจำนวนแผ่น
 */
export function useOverlay<T>() {
  const [stack, setStack] = useState<readonly T[]>([])
  useEffect(() => {
    const pop = () => setStack((s) => s.slice(0, -1))
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  const open = useCallback((overlay: T) => {
    window.history.pushState({}, '')
    setStack((s) => [...s, overlay])
  }, [])
  const close = useCallback(() => window.history.back(), [])
  return { top: stack.at(-1) ?? null, open, close }
}
