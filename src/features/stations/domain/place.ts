import { z } from 'zod'
import { distanceKm, insideRings, type LngLat } from '../../../shared/geo/distance.ts'
import { text } from '../../../shared/schema-fields.ts'
import { brandOf, mentionsBrand } from './brand.ts'

/** ประเภทของที่ที่จุดชาร์จตั้งอยู่ */
export const placeKindSchema = z.enum(['gas', 'mall', 'convenience', 'hotel', 'food', 'dealer', 'office', 'condo', 'hospital', 'school', 'temple'])
export type PlaceKind = z.infer<typeof placeKindSchema>

/** ของรอบๆ ที่ใช้ระหว่างรอชาร์จ */
export const shopKindSchema = z.enum(['convenience', 'mall', 'cafe', 'food', 'toilet'])
export type ShopKind = z.infer<typeof shopKindSchema>

export type Nearby = { kind: ShopKind; /** null = ไม่รู้ชื่อ */ name: string | null; meters: number; /** '24/7' หรือ 'HH:MM-HH:MM' ทุกวัน null = ไม่รู้ */ hours: string | null }
export type Surroundings = {
  place: PlaceKind | null
  /** มีหลักฐานว่าตั้งอยู่ในที่นั้นจริง false = เดาเพราะอยู่ใกล้ ห้ามใช้บอกว่าคนทั่วไปเข้าได้ */
  sure: boolean
  nearby: readonly Nearby[]
}

/** สร้างด้วย npm run import:nearby ห้ามแก้มือ แต่ละแถว: [key ของจุดชาร์จ, ประเภท, มีหลักฐาน, [[ชนิดร้าน, ชื่อ, เมตร, เวลา]]] */
export const stationPlacesFileSchema = z.strictObject({
  license: z.literal('ODbL 1.0, © OpenStreetMap contributors'),
  sources: z.array(z.strictObject({ name: text, license: text, url: z.url(), release: text })).min(1),
  stations: z.array(z.tuple([text, placeKindSchema.nullable(), z.boolean(), z.array(z.tuple([shopKindSchema, text.nullable(), z.int().nonnegative(), text.nullable()]))])),
})
export type StationPlacesFile = z.infer<typeof stationPlacesFileSchema>

/** ชื่อบอกประเภทได้ ลำดับมีผล เช่น คาเฟ่ในปั๊มถือเป็นปั๊ม */
const NAMES: readonly (readonly [PlaceKind, RegExp])[] = [
  // ชื่อโรงแรมมีชื่อห้างอยู่ด้วยได้ เช่น โรงแรมทวินโลตัส
  ['hotel', /^โรงแรม/],
  // หัวของ ปตท. ในมหาวิทยาลัยไม่ใช่ปั๊ม
  ['school', /(ptt|ปตท).*มหาวิทยาลัย/i],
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
export type Spot = { kind: ShopKind | 'gas' | 'hotel'; name: string | null; at: LngLat; hours: string | null }

/** แปลงที่ดินหรืออาคาร จุดชาร์จที่อยู่ข้างในตั้งอยู่ในที่นั้นจริง */
export type Venue = { kind: 'gas' | 'mall' | 'convenience'; rings: readonly (readonly LngLat[])[] }

/** อยู่ใกล้แค่ไหนจึงถือว่าตั้งอยู่ในที่นั้น */
const INSIDE: readonly [readonly ['gas', number], ...(readonly [PlaceKind & Spot['kind'], number])[]] = [
  ['gas', 70],
  ['mall', 80],
  ['convenience', 30],
  ['hotel', 50],
]
const NEARBY_M = 150
/** ชนิดเดียวกันที่ห่างไม่เกินนี้ อันที่ไม่มีชื่อถือว่าเป็นร้านเดียวกับอันที่มีชื่อ */
const SAME_SHOP_M = 15
/** ชนิดเดียวกันไม่เกินกี่ร้าน เพื่อให้เห็นหลายชนิด */
const PER_KIND = 2
const CELL = 100
const cell = (x: number, y: number) => `${x} ${y}`
/** วัดระหว่างตัวร้าน ระยะจากจุดชาร์จเท่ากันอาจอยู่คนละฝั่ง */
const sameSpot = (a: { at: LngLat }, b: { at: LngLat }) => distanceKm(a.at, b.at) * 1000 <= SAME_SHOP_M

/** ค้นจากช่องตารางรอบๆ เพราะร้านทั้งประเทศมีหลายหมื่นแห่ง */
export function createSurroundings(spots: readonly Spot[], venues: readonly Venue[] = []) {
  const areas = venues.map((v) => {
    const points = v.rings.flat()
    const [lngs, lats] = [points.map((p) => p[0]), points.map((p) => p[1])]
    return { ...v, west: Math.min(...lngs), east: Math.max(...lngs), south: Math.min(...lats), north: Math.max(...lats) }
  })
  const venueAt = (at: LngLat) => areas.find((a) => at[0] >= a.west && at[0] <= a.east && at[1] >= a.south && at[1] <= a.north && insideRings(at, a.rings))?.kind ?? null
  const cells = new Map<string, Spot[]>()
  for (const spot of spots) {
    const key = cell(Math.floor(spot.at[0] * CELL), Math.floor(spot.at[1] * CELL))
    cells.set(key, [...(cells.get(key) ?? []), spot])
  }
  /**
   * known = ประเภทที่รู้จากแหล่งข้อมูลหรือชื่อ มาก่อนเสมอ ต่อมาคือแปลงที่จุดตั้งอยู่
   * แล้วเป็นปั๊มของเจ้าเดียวกับหัวชาร์จ (operator) ที่เหลือเดาจากสิ่งที่อยู่ใกล้ ซึ่งไม่ถือเป็นหลักฐาน
   */
  return function around(at: LngLat, known: PlaceKind | null, operator: string | null = null): Surroundings {
    const [x, y] = [Math.floor(at[0] * CELL), Math.floor(at[1] * CELL)]
    const close = [-1, 0, 1]
      .flatMap((dx) => [-1, 0, 1].flatMap((dy) => cells.get(cell(x + dx, y + dy)) ?? []))
      .map(({ kind, name, hours, at: there }) => ({ kind, name, hours, at: there, meters: Math.round(distanceKm(at, there) * 1000) }))
      .filter((s) => s.meters <= NEARBY_M)
      .toSorted((a, b) => a.meters - b.meters)
    const [[, gasM]] = INSIDE
    const ownPump = operator !== null && close.some((s) => s.kind === 'gas' && s.meters <= gasM && mentionsBrand(operator, brandOf({ operator: s.name, name: null })))
    const proven = known ?? venueAt(at) ?? (ownPump ? 'gas' : null)
    const place = proven ?? INSIDE.find(([kind, meters]) => close.some((s) => s.kind === kind && s.meters <= meters))?.[0] ?? null
    const nearby: Nearby[] = []
    for (const shop of close) {
      const { kind, name, meters } = shop
      if (kind === 'gas' || kind === 'hotel') continue
      if (name === null && close.some((s) => s.kind === kind && s.name !== null && Math.abs(s.meters - meters) <= SAME_SHOP_M)) continue
      const same = nearby.filter((n) => n.kind === kind)
      if (same.length >= (kind === 'toilet' ? 1 : PER_KIND) || same.some((n) => n.name === name)) continue
      // ร้านเดียวกันจากอีกแหล่งอาจเป็นอันเดียวที่รู้เวลา ถ้าบอกไม่ตรงกันก็ไม่เดา
      // อันไม่มีชื่อที่อยู่ติดหลายร้าน บอกไม่ได้ว่าเป็นของร้านไหน
      const lends = (s: (typeof close)[number]) =>
        s === shop || (name !== null && s.kind === kind && sameSpot(s, shop) && (s.name === name || (s.name === null && !close.some((n) => n.kind === kind && n.name !== null && sameSpot(n, s) && (n.name !== name || !sameSpot(n, shop))))))
      const hoursSeen = new Set(close.flatMap((s) => (s.hours !== null && lends(s) ? [s.hours] : [])))
      const [hours = null] = hoursSeen.size === 1 ? hoursSeen : []
      nearby.push({ kind, name, meters, hours })
    }
    return { place, sure: proven !== null, nearby }
  }
}

/** ที่ที่ใครก็เข้าได้โดยไม่ต้องเป็นลูกค้าที่พัก หรือคนในหน่วยงาน และมีหลักฐานว่าจุดชาร์จอยู่ในนั้น */
export const inPublicPlace = ({ place, sure }: Surroundings) => sure && (place === 'gas' || place === 'mall' || place === 'convenience')

/** ขายของใช้ ไม่มีของกิน */
const NO_FOOD = /muji|daiso|home ?pro|โฮมโปร|ไทวัสดุ|วัสดุ|global|โกลบอล|index living|mr\.? ?d\.?i\.?y/i

/** มีที่ซื้อของกินหรือนั่งรอในระยะเดิน */
export const hasFood = ({ place, nearby }: Surroundings) => place === 'mall' || place === 'convenience' || place === 'food' || nearby.some((n) => n.kind !== 'toilet' && !NO_FOOD.test(n.name ?? ''))
