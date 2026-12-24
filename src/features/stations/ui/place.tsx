import { BedDouble, Building, Building2, Car, Coffee, Fuel, GraduationCap, Hospital, Landmark, ShoppingBag, Store, Toilet, Utensils, type LucideIcon } from 'lucide-react'
import { Fold } from '../../../shared/ui/fold.tsx'
import type { MapStation } from '../domain/merge.ts'
import { inPublicPlace, type PlaceKind, type ShopKind } from '../domain/place.ts'
import { accessNote, placeName, SHOP_NAMES, shopHours } from './labels.ts'

const PLACE_ICONS: Record<PlaceKind, LucideIcon> = { gas: Fuel, mall: ShoppingBag, convenience: Store, hotel: BedDouble, food: Utensils, dealer: Car, office: Building2, condo: Building, hospital: Hospital, school: GraduationCap, temple: Landmark }
const SHOP_ICONS: Record<ShopKind, LucideIcon> = { convenience: Store, mall: ShoppingBag, cafe: Coffee, food: Utensils, toilet: Toilet }

/** จุดนี้อยู่ในที่แบบไหน เข้าได้ไหม และมีอะไรทำระหว่างรอ */
export function PlaceCard({ station: s }: { station: MapStation }) {
  const Icon = s.place && PLACE_ICONS[s.place]
  const open = s.access === 'public' || (s.access === null && inPublicPlace(s))
  return (
    <>
      {s.place && Icon && (
        <div className="flex items-center gap-2.5">
          <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-lg text-surface ${open ? 'bg-sign' : 'bg-muted'}`}>
            <Icon size={18} />
          </span>
          <p className="min-w-0 leading-snug">
            <strong className="font-semibold">{placeName(s)}</strong> {accessNote(s)}
          </p>
        </div>
      )}
      {s.nearby.length > 0 && (
        <Fold title={`ระหว่างรอชาร์จ มี ${s.nearby.length} ที่ใกล้ๆ`}>
          <ul className="divide-y divide-line">
            {s.nearby.map(({ kind, name, meters, hours }) => {
              const ShopIcon = SHOP_ICONS[kind]
              return (
                <li key={`${kind} ${name} ${meters}`} className="flex items-center gap-2.5 py-2">
                  <ShopIcon aria-hidden size={20} className="shrink-0 text-info" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{name ?? SHOP_NAMES[kind]}</span>
                    {hours !== null && <span className="block text-note text-muted">{shopHours(hours)}</span>}
                  </span>
                  <span className="text-note text-muted">{`${meters} ม.`}</span>
                </li>
              )
            })}
          </ul>
          <p className="text-note text-muted">ระยะเส้นตรง ร้านที่ไม่มีเวลาคือเราไม่รู้</p>
        </Fold>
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
          {placeName(s)}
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
