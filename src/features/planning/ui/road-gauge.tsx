import { gaugeShapes } from './gauge.ts'

type Props = { start: number | null; end: number | null; reserve: number; first?: boolean; last?: boolean }

/** ถนนที่บอกแบต เป็นภาพประกอบ ข้อมูลทั้งหมดอยู่ในข้อความข้างๆ */
export function RoadGauge({ start, end, reserve, first = false, last = false }: Props) {
  const rounding = `${first ? 'rounded-t-full' : ''} ${last ? 'rounded-b-full' : ''}`
  return (
    <div aria-hidden className="relative w-12 shrink-0">
      <div className={`absolute inset-y-0 left-1.5 w-9 bg-rail ${rounding}`} />
      <svg viewBox="0 0 48 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
        {start !== null && end !== null && gaugeShapes(start, end, reserve).map(({ points, low }) => <polygon key={points} points={points} className={low ? 'fill-low-route' : 'fill-route'} />)}
        <line x1="24" x2="24" y1="0" y2="100" strokeWidth="2" strokeDasharray="6 8" vectorEffect="non-scaling-stroke" className="stroke-surface" />
      </svg>
    </div>
  )
}
