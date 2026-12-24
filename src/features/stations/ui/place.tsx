import { BedDouble, Building, Building2, Car, Coffee, Fuel, GraduationCap, Hospital, Landmark, ShoppingBag, Store, Toilet, Utensils, type LucideIcon } from 'lucide-react'
import type { MapStation } from '../domain/merge.ts'
import { isPublicPlace, type PlaceKind, type ShopKind } from '../domain/place.ts'
import { accessNote, PLACE_NAMES, SHOP_NAMES } from './labels.ts'

const PLACE_ICONS: Record<PlaceKind, LucideIcon> = { gas: Fuel, mall: ShoppingBag, convenience: Store, hotel: BedDouble, food: Utensils, dealer: Car, office: Building2, condo: Building, hospital: Hospital, school: GraduationCap, temple: Landmark }
const SHOP_ICONS: Record<ShopKind, LucideIcon> = { convenience: Store, mall: ShoppingBag, cafe: Coffee, food: Utensils, toilet: Toilet }

/** จุดนี้อยู่ในที่แบบไหน เข้าได้ไหม และมีอะไรทำระหว่างรอ */
export function PlaceCard({ station: s }: { station: MapStation }) {
  const Icon = s.place && PLACE_ICONS[s.place]
  const open = s.access === 'public' || (s.access === null && isPublicPlace(s.place))
  return (
    <>
      {s.place && Icon && (
        <div className={`flex items-center gap-3 rounded-[0.875rem] border-3 p-2.5 ${open ? 'border-sign' : 'border-line'}`}>
          <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-[0.7rem] text-surface ${open ? 'bg-sign' : 'bg-muted'}`}>
            <Icon size={25} />
          </span>
          <p className="min-w-0 leading-snug">
            <strong className="block text-lead font-semibold">{PLACE_NAMES[s.place]}</strong>
            {accessNote(s)}
          </p>
        </div>
      )}
      {s.nearby.length > 0 && (
        <section>
          <h3 className="text-lead font-semibold">ระหว่างรอชาร์จ</h3>
          <ul className="divide-y divide-line">
            {s.nearby.map(({ kind, name, meters }) => {
              const ShopIcon = SHOP_ICONS[kind]
              return (
                <li key={`${kind} ${name} ${meters}`} className="flex items-center gap-2.5 py-2">
                  <ShopIcon aria-hidden size={20} className="shrink-0 text-info" />
                  <span className="min-w-0 flex-1 font-medium">{name ?? SHOP_NAMES[kind]}</span>
                  <span className="text-note text-muted">{`${meters} ม.`}</span>
                </li>
              )
            })}
          </ul>
          <p className="text-note text-muted">ระยะเส้นตรง เราไม่รู้เวลาเปิดปิดของร้าน</p>
        </section>
      )}
    </>
  )
}

/** บรรทัดสั้นในรายการ: ประเภทสถานที่กับไอคอนของที่มีรอบๆ */
export function PlaceLine({ station: s }: { station: MapStation }) {
  const Icon = s.place && PLACE_ICONS[s.place]
  const shops = [...new Set(s.nearby.map((n) => n.kind))]
  if (!Icon && shops.length === 0) return null
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-note">
      {s.place && Icon && (
        <span className="inline-flex items-center gap-1 font-medium text-sign">
          <Icon aria-hidden size={16} />
          {PLACE_NAMES[s.place]}
        </span>
      )}
      {shops.length > 0 && (
        <span className="inline-flex gap-1.5 text-info">
          <span className="sr-only">{`ใกล้ๆ มี${shops.map((k) => SHOP_NAMES[k]).join(' ')}`}</span>
          {shops.map((kind) => {
            const ShopIcon = SHOP_ICONS[kind]
            return <ShopIcon key={kind} aria-hidden size={16} />
          })}
        </span>
      )}
    </span>
  )
}
