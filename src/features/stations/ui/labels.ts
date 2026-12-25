import { brandOf } from '../domain/brand.ts'
import type { MapStation } from '../domain/merge.ts'
import { inPublicPlace, type PlaceKind, type ShopKind, type Surroundings } from '../domain/place.ts'
import type { Charger, Connector } from '../domain/schema.ts'
import { checkedOn, connectorUnknown, hasLimitedHours, isConfirmed, isStale, likelyUse, matchingChargers } from '../domain/usable.ts'

export const connectorName = (connector: Connector | null) => (connector === null ? 'ไม่ทราบชนิดหัว' : connector === 'other' ? 'หัวอื่น' : connector)

export const stationName = (s: MapStation) => s.name ?? s.operator ?? 'จุดชาร์จไม่ทราบชื่อ'

/** ชื่อที่ตัดผู้ให้บริการนำหน้าออก ใช้เมื่อแสดงผู้ให้บริการแยกบรรทัดอยู่แล้ว */
export function shortName(s: MapStation): string {
  const name = stationName(s)
  return s.operator !== null && name.startsWith(`${s.operator} `) ? name.slice(s.operator.length + 1) : name
}

/** หัว DC ถ้ามี ไม่มีจึงดูหัว AC เพราะคนเลือกจุดจากหัวที่เร็วที่สุด */
function fastest({ chargers }: MapStation): readonly Charger[] {
  const dc = chargers.filter((c) => c.type === 'DC')
  return dc.length > 0 ? dc : chargers
}

/** เช่น "120 kW" "ตู้ 120 kW" หรือ "AC 22 kW" null = ไม่ทราบ */
export function topPower(s: MapStation): string | null {
  const heads = fastest(s)
  const known = heads.flatMap((c) => (c.kw === null ? [] : [c.kw]))
  const cabinets = heads.flatMap((c) => c.cabinetKw ?? [])
  if (known.length > 0) return `${heads[0]?.type === 'AC' ? 'AC ' : ''}${Math.max(...known)} kW`
  return cabinets.length > 0 ? `ตู้ ${Math.max(...cabinets)} kW` : null
}

/** จำนวนหัวกลุ่มเดียวกับ topPower null = ไม่ทราบจำนวนครบทุกแบบ */
export function headCount(s: MapStation): string | null {
  const heads = fastest(s)
  if (heads.length === 0 || heads.some((c) => c.count === null)) return null
  return `${heads.reduce((sum, c) => sum + (c.count ?? 0), 0)} หัว`
}

/** เหลือเฉพาะหัวที่ใช้กับรถได้ ไม่มีเลยแสดงทั้งหมด */
export function forCar(s: MapStation, connector: Connector | null): MapStation {
  const chargers = matchingChargers(s, connector)
  return chargers.length > 0 ? { ...s, chargers } : s
}

/** ข้อความใต้หมุด ว่าง = ไม่รู้ทั้งความเร็วและจำนวนหัว */
export const pinText = (s: MapStation) => [topPower(s), headCount(s)].filter((x) => x !== null).join(' · ')

/** หัว DC ที่ใช้กับรถคันนี้ได้ */
export function usableHeads(s: MapStation, connector: Connector | null): string {
  if (likelyUse(s, connector)) return 'น่าจะมี CCS2'
  const heads = matchingChargers(s, connector)
  if (heads.length === 0) return s.chargers.length === 0 || connectorUnknown(s, connector) ? 'ไม่ทราบชนิดหัว' : 'ใช้กับรถคันนี้ไม่ได้'
  const counts = heads.flatMap((c) => (c.count === null ? [] : [c.count]))
  const powers = heads.flatMap((c) => (c.kw === null ? [] : [c.kw]))
  const cabinets = heads.flatMap((c) => c.cabinetKw ?? [])
  const count = counts.length === heads.length ? `ใช้ได้ ${counts.reduce((a, b) => a + b, 0)} หัว` : 'ใช้ได้ ไม่ทราบจำนวนหัว'
  if (powers.length > 0) return `${count} แรงสุด ${Math.max(...powers)} kW`
  return cabinets.length > 0 ? `${count} ตู้ ${Math.max(...cabinets)} kW` : count
}

const describeCharger = ({ type, connector, kw, cabinetKw, count }: Charger) =>
  [connector === null ? `${type} ไม่ทราบชนิดหัว` : connectorName(connector), kw === null ? (cabinetKw === undefined ? '' : `ตู้ ${cabinetKw} kW`) : `${kw} kW`, count === null ? '' : `${count} หัว`].filter((x) => x !== '').join(' ')

export const describeChargers = (chargers: readonly Charger[]) => (chargers.length === 0 ? 'ไม่ทราบชนิดหัว' : chargers.map(describeCharger).join(', '))

const PLACE_NAMES: Record<PlaceKind, string> = {
  gas: 'ปั๊มน้ำมัน',
  mall: 'ห้างหรือซูเปอร์มาร์เก็ต',
  convenience: 'ร้านสะดวกซื้อ',
  hotel: 'โรงแรมหรือรีสอร์ต',
  food: 'ร้านอาหารหรือคาเฟ่',
  dealer: 'ศูนย์รถยนต์',
  office: 'สำนักงานหรือหน่วยงาน',
  condo: 'คอนโดหรือหอพัก',
  hospital: 'โรงพยาบาล',
  school: 'สถานศึกษา',
  temple: 'วัด',
}
/** ไม่มีหลักฐานว่าอยู่ข้างใน จึงบอกแค่ว่าอยู่ติดกัน null = ไม่รู้ประเภท */
export const placeName = ({ place, sure }: Surroundings) => place && `${sure ? '' : 'ติดกับ'}${PLACE_NAMES[place]}`

export const SHOP_NAMES: Record<ShopKind, string> = { convenience: 'ร้านสะดวกซื้อ', mall: 'ซูเปอร์มาร์เก็ต', cafe: 'คาเฟ่', food: 'ร้านอาหาร', toilet: 'ห้องน้ำ' }

const ACCESS = { public: 'เปิดให้คนทั่วไป', customer: 'เฉพาะลูกค้าของสถานที่', restricted: 'ไม่เปิดให้คนทั่วไป' }
/** ไม่มีแหล่งไหนบอกว่าใครใช้ได้ จึงบอกจากประเภทของที่ */
const ASK_FIRST: Partial<Record<PlaceKind, string>> = { hotel: 'อาจต้องเป็นลูกค้าที่พัก โทรถามก่อน', condo: 'อาจใช้ได้เฉพาะผู้พักอาศัย ถามก่อน', food: 'อาจต้องเป็นลูกค้าของร้าน' }

/** ใครเข้าไปใช้จุดนี้ได้ */
export function accessNote(s: MapStation): string {
  const { access, place } = s
  // shortcut: คนขับ Tesla จะใช้จุดเหล่านี้ในแผนไม่ได้, เพิ่มยี่ห้อรถในค่ารถเมื่อมีคนใช้ Tesla
  if (access === 'restricted' && brandOf(s) === 'tesla') return 'เฉพาะรถ Tesla'
  if (access !== null) return ACCESS[access]
  if (inPublicPlace(s)) return 'คนทั่วไปเข้าได้'
  return (place && ASK_FIRST[place]) ?? 'ไม่แน่ใจว่าคนทั่วไปใช้ได้'
}

/** เช่น "ปั๊มน้ำมัน ใกล้ๆ มี 7-Eleven, Café Amazon" null = ไม่รู้ทั้งคู่ */
export function waitText(s: Surroundings): string | null {
  const name = placeName(s)
  const shops = [...new Set(s.nearby.map((n) => n.name ?? SHOP_NAMES[n.kind]))].slice(0, 3)
  const parts = [...(name ? [name] : []), ...(shops.length > 0 ? [`ใกล้ๆ มี ${shops.join(', ')}`] : [])]
  return parts.length === 0 ? null : parts.join(' ')
}

const DAYS: readonly (readonly [RegExp, string])[] = [[/Mo-Su/g, 'ทุกวัน'], [/; PH off/g, ' ปิดวันหยุดราชการ'], [/Mo/g, 'จ.'], [/Tu/g, 'อ.'], [/We/g, 'พ.'], [/Th/g, 'พฤ.'], [/Fr/g, 'ศ.'], [/Sa/g, 'ส.'], [/Su/g, 'อา.']]

/** เวลาเปิดแบบ OSM เป็นภาษาไทย เช่น "Mo-Su 08:00-16:00; PH off" */
export const hoursText = (openHours: string) => (openHours.includes('24/7') ? 'ตลอด 24 ชม.' : DAYS.reduce((text, [code, thai]) => text.replace(code, thai), openHours))

/** เวลาเปิดของร้าน รูปแบบมีแค่ที่ simpleHours คืนมา */
export const shopHours = (hours: string) => (hours === '24/7' ? 'เปิดตลอด 24 ชม.' : `เปิด ${hours}`)

/** คำเตือนของจุดที่ likelyUse */
export const likelyNote = (s: MapStation) => (s.chargers.length > 0 ? 'หัว DC น่าจะเป็น CCS2 แต่ยังไม่ยืนยันรายสาขา เช็กในแอปก่อนไป' : 'น่าจะมี CCS2 แต่ยังไม่ยืนยัน บางสาขาอาจมีแค่ Type 2 เช็กในแอปก่อนไป')

/** ในรายการคำเตือนนี้ขึ้นเกือบทุกแถว จึงใช้แบบสั้น ฉบับเต็มอยู่ในรายละเอียด */
export const shortWarning = (s: MapStation, warning: string) => (warning === likelyNote(s) ? 'น่าจะมี CCS2 ยังไม่ยืนยัน เช็กก่อนไป' : warning)

/** หัวชาร์จในรายการ null = คำเตือนบอกอยู่แล้ว */
export const listHeads = (s: MapStation, connector: Connector | null) => (likelyUse(s, connector) ? null : usableHeads(s, connector))

/** เรื่องที่ผู้ใช้ต้องรู้ก่อนเลือกจุดนี้ */
export function stationWarnings(s: MapStation, connector: Connector | null): string[] {
  const warnings: string[] = []
  if (!isConfirmed(s)) warnings.push('ยังไม่ยืนยันว่ามีจริง')
  else if (s.verified && s.station.status === 'unavailable') warnings.push('ใช้ไม่ได้ตอนตรวจล่าสุด')
  if (s.access !== 'public' && !(s.access === null && inPublicPlace(s))) warnings.push(accessNote(s))
  if (s.caution !== null) warnings.push(s.caution)
  // เข้าไปใช้ไม่ได้อยู่แล้ว หัวแบบไหนไม่ช่วยให้ตัดสินใจ
  if (s.access === 'restricted') return warnings
  if (s.openHours !== null && hasLimitedHours(s)) warnings.push(`เปิด ${hoursText(s.openHours)} นอกเวลานี้ชาร์จไม่ได้`)
  if (likelyUse(s, connector)) warnings.push(likelyNote(s))
  else if (connectorUnknown(s, connector)) warnings.push(`ไม่รู้ว่ามีหัว ${connectorName(connector)} ไหม เช็กในแอปก่อนไป`)
  else if (connector !== null && matchingChargers(s, connector).length === 0) warnings.push(`${[...new Set(s.chargers.map((c) => connectorName(c.connector)))].join(', ')} ใช้ชาร์จ DC กับรถคันนี้ไม่ได้`)
  return warnings
}

const thaiDate = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric', calendar: 'gregory', timeZone: 'Asia/Bangkok' })

export const dateText = (date: Date) => thaiDate.format(date)

/** บอกรวมครั้งเดียวต่อหน้า เพราะข้อมูลส่วนใหญ่เก่าพร้อมกัน ใส่ทุกจุดแล้วคำเตือนอื่นจะไม่เด่น */
export function staleNote(stations: readonly MapStation[], now: Date): string | null {
  const dates = stations.flatMap((s) => (s.verified && isStale(s.station, now) ? [checkedOn(s.station).getTime()] : []))
  return dates.length === 0 ? null : `ข้อมูลจุดชาร์จตรวจไว้ตั้งแต่ ${thaiDate.format(Math.min(...dates))} เช็กในแอปผู้ให้บริการก่อนออก`
}

export const SOURCE_NAMES = { osm: 'OpenStreetMap', foursquare: 'Foursquare OS Places', overture: 'Overture Maps' }

export function dataDate(s: MapStation): string {
  if (s.verified) return `ตรวจล่าสุด ${thaiDate.format(checkedOn(s.station))}`
  const date = s.editedAt === null ? 'ไม่ทราบ' : thaiDate.format(new Date(s.editedAt))
  return s.from === 'external' ? `จากแหล่งภายนอก อัปเดต ${date}` : `จาก ${SOURCE_NAMES[s.from]} แก้ล่าสุด ${date}`
}
