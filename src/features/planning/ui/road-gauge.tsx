import { gaugeStyle } from './gauge.ts'

type Props = { start: number | null; end: number | null; reserve: number; first?: boolean; last?: boolean }

/** ถนนที่บอกแบต เป็นภาพประกอบ ข้อมูลทั้งหมดอยู่ในข้อความข้างๆ */
export function RoadGauge({ start, end, reserve, first = false, last = false }: Props) {
  // ปลายมนของแถบแรกและแถบสุดท้ายตามพื้นถนน (Road) ส่วนแถบกลางยื่น 1px กันรอยต่อ
  const ends = `${first ? 'overflow-hidden rounded-t-full' : ''} ${last ? 'overflow-hidden rounded-b-full' : ''}`
  return (
    <div aria-hidden className="relative z-1 w-[48px] shrink-0 px-[6px]">
      <div className={`relative h-full ${ends}`}>
        <div className="absolute inset-x-0 -inset-y-px transition-[clip-path] duration-480 ease-main" style={gaugeStyle(start ?? 0, start === null ? 0 : (end ?? 0), reserve)} />
      </div>
    </div>
  )
}

/** พื้นถนนยาวตลอดแผน วางใน <ol> ที่เป็น relative */
export function Road() {
  return (
    <div aria-hidden>
      <div className="absolute inset-y-0 left-[6px] w-[36px] rounded-full bg-rail" />
      <div className="absolute inset-y-0 left-[23px] z-1 border-l-2 border-dashed border-surface" />
    </div>
  )
}
