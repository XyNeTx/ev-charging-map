import { gaugeStyle } from './gauge.ts'

type Props = { start: number | null; end: number | null; reserve: number; first?: boolean; last?: boolean }

/** ถนนที่บอกแบต เป็นภาพประกอบ ข้อมูลทั้งหมดอยู่ในข้อความข้างๆ */
export function RoadGauge({ start, end, reserve, first = false, last = false }: Props) {
  const rounding = `${first ? 'rounded-t-full' : ''} ${last ? 'rounded-b-full' : ''}`
  return (
    <div aria-hidden className="w-[48px] shrink-0 px-[6px]">
      <div className={`relative h-full overflow-hidden bg-rail ${rounding}`}>
        <div className="absolute inset-0 transition-[clip-path] duration-480 ease-main" style={gaugeStyle(start ?? 0, start === null ? 0 : (end ?? 0), reserve)} />
        <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 border-l-2 border-dashed border-surface" />
      </div>
    </div>
  )
}
