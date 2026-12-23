import { useCallback, useEffect, useState } from 'react'

/**
 * หน้าหรือแผ่นที่เปิดซ้อนกัน ปุ่ม back ของเครื่องปิดอันบนสุด โดยไม่เปลี่ยน URL
 * ปิดทุกทางผ่าน history เพื่อให้จำนวนครั้งที่กด back ตรงกับจำนวนที่ซ้อนอยู่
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
  return { stack, open, close }
}
