const CENTER = 24
const FULL_WIDTH = 30

export type GaugeShape = { points: string; low: boolean }

/** แถบแบตในถนน กว้างตาม % ในกรอบ 48 x 100 แยกส่วนที่ต่ำกว่าแบตสำรอง */
export function gaugeShapes(start: number, end: number, reserve: number): GaugeShape[] {
  const [from, to] = [Math.max(0, start), Math.max(0, end)]
  const crosses = from !== to && Math.min(from, to) < reserve && Math.max(from, to) > reserve
  const cut = crosses ? ((from - reserve) / (from - to)) * 100 : null
  const shape = (y1: number, p1: number, y2: number, p2: number): GaugeShape => {
    const [a, b] = [(p1 / 100) * (FULL_WIDTH / 2), (p2 / 100) * (FULL_WIDTH / 2)]
    const corners = [[CENTER - a, y1], [CENTER + a, y1], [CENTER + b, y2], [CENTER - b, y2]]
    return { points: corners.map((c) => c.map((n) => n.toFixed(2)).join()).join(' '), low: Math.max(p1, p2) <= reserve && Math.min(p1, p2) < reserve }
  }
  return cut === null ? [shape(0, from, 100, to)] : [shape(0, from, cut, reserve), shape(cut, reserve, 100, to)]
}
