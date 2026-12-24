import { z } from 'zod'
import type { Spot } from '../domain/place.ts'

/** ชื่อร้านที่เขียนได้หลายแบบ ใช้ชื่อเดียวเพื่อไม่ให้ร้านเดียวกันจากสองแหล่งขึ้นซ้ำ */
const BRANDS: readonly (readonly [RegExp, string])[] = [
  [/7[- ]?(eleven|11)|เซเว่น/i, '7-Eleven'],
  [/amazon|อเมซอน/i, 'Café Amazon'],
  [/big ?c mini|มินิ ?บิ๊กซี|บิ๊กซี ?มินิ/i, 'Big C Mini'],
  [/big ?c|บิ๊กซี/i, 'Big C'],
  [/lotus|โลตัส/i, "Lotus's"],
  [/makro|แม็คโคร/i, 'Makro'],
  [/tops daily|ท็อปส์ ?เดลี่/i, 'Tops Daily'],
  [/\btops\b|ท็อปส์/i, 'Tops'],
  [/\bkfc\b|เคเอฟซี/i, 'KFC'],
  [/mcdonald|แมคโดนัลด์/i, "McDonald's"],
  [/starbucks|สตาร์บัคส์/i, 'Starbucks'],
  [/jiffy|จิฟฟี่/i, 'Jiffy'],
  [/inthanin|อินทนิล/i, 'Inthanin'],
  [/\bcj\b|ซีเจ/i, 'CJ'],
  [/lawson|ลอว์สัน/i, 'Lawson 108'],
  [/family ?mart|แฟมิลี่ ?มาร์ท/i, 'FamilyMart'],
]
const MAX_NAME = 40

export function shopName(...names: readonly (string | undefined)[]): string | null {
  const [first] = names.flatMap((n) => (n?.trim() ? [n.trim()] : []))
  if (first === undefined) return null
  return BRANDS.find(([pattern]) => pattern.test(first))?.[1] ?? (first.length > MAX_NAME ? `${first.slice(0, MAX_NAME - 1)}…` : first)
}

type Tags = Readonly<Record<string, unknown>>
const EATERIES = ['restaurant', 'fast_food', 'food_court']
const MALLS = ['mall', 'department_store', 'supermarket']
const STAYS = ['hotel', 'motel', 'resort', 'guest_house']

/** tag แบบเดียวกันทั้ง OpenStreetMap และ All the Places */
export function spotKind({ amenity, shop, tourism }: Tags): Spot['kind'] | null {
  if (amenity === 'fuel') return 'gas'
  if (shop === 'convenience') return 'convenience'
  if (typeof shop === 'string' && MALLS.includes(shop)) return 'mall'
  if (amenity === 'cafe') return 'cafe'
  if (typeof amenity === 'string' && EATERIES.includes(amenity)) return 'food'
  if (amenity === 'toilets') return 'toilet'
  return typeof tourism === 'string' && STAYS.includes(tourism) ? 'hotel' : null
}

const tag = (tags: Tags, key: string) => {
  const value = tags[key]
  return typeof value === 'string' ? value : undefined
}
const point = z.tuple([z.number(), z.number()])

const toSpot = (tags: Tags, at: unknown): Spot[] => {
  const kind = spotKind(tags)
  const place = point.safeParse(at)
  return kind && place.success ? [{ kind, name: shopName(tag(tags, 'brand'), tag(tags, 'name:th'), tag(tags, 'name')), at: place.data }] : []
}

export const chainSpots = (features: readonly { properties: Tags; geometry?: { coordinates: unknown } | null | undefined }[]): Spot[] => features.flatMap((f) => toSpot(f.properties, f.geometry?.coordinates))

type Element = { tags: Tags; lat?: number | undefined; lon?: number | undefined; center?: { lat: number; lon: number } | undefined }
export const osmSpots = (elements: readonly Element[]): Spot[] => elements.flatMap((e) => toSpot(e.tags, e.center ? [e.center.lon, e.center.lat] : [e.lon, e.lat]))
