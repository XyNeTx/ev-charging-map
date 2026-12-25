/** ช่วงของเส้นทางที่ไต่หรือลงอย่างเดียว กม. นับจากต้นทริป */
export type Climb = { fromKm: number; toKm: number; climbM: number; descentM: number }

/** เลื่อนไปต่อท้ายขาก่อนหน้า */
export const shiftClimbs = (climbs: readonly Climb[], byKm: number): Climb[] => climbs.map((c) => ({ ...c, fromKm: c.fromKm + byKm, toKm: c.toKm + byKm }))

export type Height = { km: number; m: number }

/** ข้อมูลความสูงคลาดได้หลายเมตร เปลี่ยนสะสมไม่ถึงนี้ไม่นับ */
const NOISE_M = 10

/** ลำดับของยอดและก้นที่ต่างกันเกิน NOISE_M รวมปลายทั้งสองข้าง */
function turningPoints(heights: readonly Height[]): number[] {
  const m = (i: number) => heights[i]?.m ?? 0
  const turns = [0]
  let top = 0
  let bottom = 0
  /** 1 = กำลังไต่, -1 = กำลังลง, 0 = ยังไม่รู้ */
  let way = 0
  for (let i = 1; i < heights.length; i++) {
    if (m(i) > m(top)) top = i
    if (m(i) < m(bottom)) bottom = i
    if (way >= 0 && m(top) - m(i) >= NOISE_M) {
      if (way === 1 || top > 0) turns.push(top)
      way = -1
      bottom = i
    } else if (way <= 0 && m(i) - m(bottom) >= NOISE_M) {
      if (way === -1 || bottom > 0) turns.push(bottom)
      way = 1
      top = i
    }
  }
  if (way !== 0) turns.push(way === 1 ? top : bottom)
  return turns
}

/** แปลงความสูงตามเส้นทางเป็นช่วงไต่และลง startKm = กม. ของทริปที่ขานี้เริ่ม */
export function climbsOf(heights: readonly Height[], startKm: number): Climb[] {
  const turns = turningPoints(heights)
  let level = heights[0]?.m ?? 0
  return heights.slice(1).map((to, i) => {
    const end = turns.find((t) => t > i)
    const goal = end === undefined ? level : (heights[end]?.m ?? level)
    // ภายในช่วงไต่ใช้ความสูงสูงสุดที่ผ่านมา ช่วงลงใช้ต่ำสุด รวมแล้วจึงเท่ากับผลต่างของยอดกับก้นพอดี
    const next = goal > level ? Math.max(level, Math.min(goal, to.m)) : Math.min(level, Math.max(goal, to.m))
    const climb = { fromKm: startKm + (heights[i]?.km ?? 0), toKm: startKm + to.km, climbM: Math.max(0, next - level), descentM: Math.max(0, level - next) }
    level = next
    return climb
  })
}
