import { useLayoutEffect, useRef, useState } from 'react'

const CAR_HEIGHT = 30
const FROM_TOP = 12

/**
 * รถมองจากด้านบน จอดที่ต้นทาง หรือที่จุดแวะที่เพิ่งเลือก (parkedAt) แล้วเสียบสายชาร์จ
 * ต้องอยู่ใน <ol> ที่เป็น relative และมี data-row ของต้นทาง (start) กับจุดแวะแต่ละจุด
 */
export function RoadCar({ parkedAt }: { parkedAt: number | null }) {
  const car = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    const road = car.current?.closest('ol')
    if (!road) return undefined
    const place = () => {
      const row = road.querySelector<HTMLElement>(`[data-row="${parkedAt ?? 'start'}"]`) ?? road.querySelector<HTMLElement>('[data-row="start"]')
      if (row) setTop(row.offsetTop)
    }
    place()
    const watcher = new ResizeObserver(place)
    watcher.observe(road)
    return () => watcher.disconnect()
  }, [parkedAt])
  return (
    <div ref={car} aria-hidden className="pointer-events-none absolute left-[15px] z-1 transition-[translate] duration-800 ease-main" style={{ top: FROM_TOP, translate: `0 ${top}px`, height: CAR_HEIGHT }}>
      <svg width="18" height={CAR_HEIGHT} viewBox="0 0 18 30">
        <rect x="1" y="1" width="16" height="28" rx="6" className="fill-ink" />
        <rect x="3.5" y="7" width="11" height="5" rx="2" className="fill-lavender" />
        <rect x="3.5" y="20" width="11" height="4" rx="1.5" className="fill-lavender" />
      </svg>
      {parkedAt !== null && <span key={parkedAt} className="plug absolute top-3.5 left-[18px] h-0.5 w-[26px] origin-left bg-ink" />}
    </div>
  )
}
