import { z } from 'zod'
import { distanceKm, type LngLat } from '../../../shared/geo/distance.ts'
import { text } from '../../../shared/schema-fields.ts'

/** ประเภทของที่ที่จุดชาร์จตั้งอยู่ */
export const placeKindSchema = z.enum(['gas', 'mall', 'convenience', 'hotel', 'food', 'dealer', 'office', 'condo', 'hospital', 'school', 'temple'])
export type PlaceKind = z.infer<typeof placeKindSchema>

/** ของรอบๆ ที่ใช้ระหว่างรอชาร์จ */
export const shopKindSchema = z.enum(['convenience', 'mall', 'cafe', 'food', 'toilet'])
export type ShopKind = z.infer<typeof shopKindSchema>

export type Nearby = { kind: ShopKind; /** null = ไม่รู้ชื่อ */ name: string | null; meters: number }
export type Surroundings = { place: PlaceKind | null; nearby: readonly Nearby[] }

/** สร้างด้วย npm run import:nearby ห้ามแก้มือ แต่ละแถว: [key ของจุดชาร์จ, ประเภท, [[ชนิดร้าน, ชื่อ, เมตร]]] */
export const stationPlacesFileSchema = z.strictObject({
  license: z.literal('ODbL 1.0, © OpenStreetMap contributors'),
  sources: z.array(z.strictObject({ name: text, license: text, url: z.url(), release: text })).min(1),
  stations: z.array(z.tuple([text, placeKindSchema.nullable(), z.array(z.tuple([shopKindSchema, text.nullable(), z.int().nonnegative()]))])),
})
export type StationPlacesFile = z.infer<typeof stationPlacesFileSchema>

/** ชื่อบอกประเภทได้ ลำดับมีผล เช่น คาเฟ่ในปั๊มถือเป็นปั๊ม */
const NAMES: readonly (readonly [PlaceKind, RegExp])[] = [
  ['gas', /ปตท|พีทีที|\bptt\b|บางจาก|bangchak|เชลล์|\bshell\b|คาลเท็กซ์|caltex|ซัสโก้|susco|เอสโซ่|\besso\b|พีที |\bpt\b|ปั[๊้]ม|น้ำมัน|ปิโตรเลียม|petrol/i],
  ['mall', /เซ็นทรัล|\bcentral (?!sonrisa)|โลตัส|lotus|บิ๊กซี|\bbig ?c\b|แม็คโคร|makro|โรบินสัน|robinson|เดอะมอลล์|\bmall\b|เทอร์มินอล|terminal 21|ฟิวเจอร์ ?พาร์ค|future park|home ?pro|โฮมโปร|ไทวัสดุ|โกลบอล ?เฮ้าส์|global ?house|ห้างสรรพสินค้า|ศูนย์การค้า|พลาซ่า|plaza|\btops\b|ท็อปส์|outlet/i],
  ['convenience', /7[- ]?eleven|เซเว่น|\bcj\b|lawson/i],
  ['hospital', /โรงพยาบาล|hospital/i],
  ['hotel', /โรงแรม|รีสอร์?[ตท]|hotel|resort|hostel|โฮเทล|วิลล่า|\bvilla\b/i],
  ['condo', /คอนโด|condo|apartment|อพาร์[ทต]|หอพัก|อาคารชุด/i],
  ['dealer', /\bmg\b|เอ็มจี|\bbyd\b|\bgwm\b|\baion\b|\bneta\b|deepal|โชว์รูม|ศูนย์รถยนต์|honda|toyota|โตโยต้า/i],
  ['school', /มหาวิทยาลัย|university|วิทยาลัย|(?<!ตรงข้าม)โรงเรียน/i],
  ['temple', /(^|\s)วัด/],
  ['office', /การไฟฟ้า|กฟ[ภจอส]\.|กฟผ|เทศบาล|ศาลากลาง|สำนักงาน|อบ[ตจ]\./],
  ['food', /คาเฟ่|caf[eé]|coffee|กาแฟ|ร้านอาหาร|restaurant/i],
]

export function kindFromName(...names: readonly (string | null)[]): PlaceKind | null {
  const words = names.filter((n) => n !== null).join(' ')
  return NAMES.find(([, pattern]) => pattern.test(words))?.[0] ?? null
}

/** สถานที่รอบจุดชาร์จ ปั๊มและโรงแรมใช้บอกประเภทเท่านั้น ไม่ขึ้นเป็นร้าน */
export type Spot = { kind: ShopKind | 'gas' | 'hotel'; name: string | null; at: LngLat }

/** อยู่ใกล้แค่ไหนจึงถือว่าตั้งอยู่ในที่นั้น */
const INSIDE: readonly (readonly [PlaceKind & Spot['kind'], number])[] = [
  ['gas', 70],
  ['mall', 80],
  ['convenience', 30],
  ['hotel', 50],
]
const NEARBY_M = 150
/** ชนิดเดียวกันไม่เกินกี่ร้าน เพื่อให้เห็นหลายชนิด */
const PER_KIND = 2
const CELL = 100
const cell = (x: number, y: number) => `${x} ${y}`

/** ค้นจากช่องตารางรอบๆ เพราะร้านทั้งประเทศมีหลายหมื่นแห่ง */
export function createSurroundings(spots: readonly Spot[]) {
  const cells = new Map<string, Spot[]>()
  for (const spot of spots) {
    const key = cell(Math.floor(spot.at[0] * CELL), Math.floor(spot.at[1] * CELL))
    cells.set(key, [...(cells.get(key) ?? []), spot])
  }
  /** known = ประเภทที่รู้จากแหล่งข้อมูลหรือชื่อ มาก่อนการดูจากสิ่งที่อยู่ติดกัน */
  return function around(at: LngLat, known: PlaceKind | null): Surroundings {
    const [x, y] = [Math.floor(at[0] * CELL), Math.floor(at[1] * CELL)]
    const close = [-1, 0, 1]
      .flatMap((dx) => [-1, 0, 1].flatMap((dy) => cells.get(cell(x + dx, y + dy)) ?? []))
      .map(({ kind, name, at: there }) => ({ kind, name, meters: Math.round(distanceKm(at, there) * 1000) }))
      .filter((s) => s.meters <= NEARBY_M)
      .toSorted((a, b) => a.meters - b.meters)
    const place = known ?? INSIDE.find(([kind, meters]) => close.some((s) => s.kind === kind && s.meters <= meters))?.[0] ?? null
    const nearby: Nearby[] = []
    for (const { kind, name, meters } of close) {
      if (kind === 'gas' || kind === 'hotel') continue
      const same = nearby.filter((n) => n.kind === kind)
      if (same.length < (kind === 'toilet' ? 1 : PER_KIND) && !same.some((n) => n.name === name)) nearby.push({ kind, name, meters })
    }
    return { place, nearby }
  }
}

/** ที่ที่ใครก็เข้าได้โดยไม่ต้องเป็นลูกค้าที่พัก หรือคนในหน่วยงาน */
export const isPublicPlace = (place: PlaceKind | null) => place === 'gas' || place === 'mall' || place === 'convenience'

/** มีที่ซื้อของกินหรือนั่งรอในระยะเดิน */
export const hasFood = ({ place, nearby }: Surroundings) => place === 'mall' || place === 'convenience' || place === 'food' || nearby.some((n) => n.kind !== 'toilet')
