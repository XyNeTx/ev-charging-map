/** แถบแบตเต็ม 100% กว้าง 30 จากถนนกว้าง 36 */
const FULL_SHARE = 30 / 36
const inset = (percent: number) => 50 - (percent / 2) * FULL_SHARE

export type GaugeStyle = { clipPath: string; background: string }

/** แถบแบตในถนน กว้างตาม % ส่วนที่ต่ำกว่าแบตสำรองเป็นสีเตือน จำนวนมุมคงที่เพื่อให้ clip-path ไหลจากรูปเดิมไปรูปใหม่ได้ */
export function gaugeStyle(start: number, end: number, reserve: number): GaugeStyle {
  const [from, to] = [Math.max(0, start), Math.max(0, end)]
  const corners = [`${inset(from).toFixed(2)}% 0%`, `${(100 - inset(from)).toFixed(2)}% 0%`, `${(100 - inset(to)).toFixed(2)}% 100%`, `${inset(to).toFixed(2)}% 100%`]
  const color = (percent: number) => (percent < reserve ? 'var(--color-low-route)' : 'var(--color-route)')
  const crosses = from < reserve !== to < reserve
  const cut = crosses ? `${(((from - reserve) / (from - to)) * 100).toFixed(2)}%` : '100%'
  return { clipPath: `polygon(${corners.join(', ')})`, background: `linear-gradient(${color(from)} ${cut}, ${color(to)} ${cut})` }
}
