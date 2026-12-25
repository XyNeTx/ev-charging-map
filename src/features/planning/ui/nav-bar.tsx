import { Car, Info, MapPin, Route, type LucideIcon } from 'lucide-react'

export type Tab = 'near' | 'trip' | 'car'

const TABS: readonly { tab: Tab; label: string; Icon: LucideIcon }[] = [
  { tab: 'near', label: 'ใกล้ฉัน', Icon: MapPin },
  { tab: 'trip', label: 'วางแผน', Icon: Route },
  { tab: 'car', label: 'รถของฉัน', Icon: Car },
]

/** จอเล็กอยู่ล่าง จอกว้างเป็นแถบซ้าย */
export function NavBar({ tab, onTab, onAbout }: { tab: Tab; onTab: (tab: Tab) => void; onAbout: () => void }) {
  return (
    <nav aria-label="เมนูหลัก" className="flex-none border-t-[1.5px] border-ink bg-surface px-1.5 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] rail:w-26 rail:overflow-y-auto rail:border-t-0 rail:border-r-[1.5px] rail:px-2 rail:py-4">
      <ul className="flex rail:min-h-full rail:flex-col rail:gap-2">
        {TABS.map(({ tab: id, label, Icon }) => (
          <li key={id} className="min-w-0 flex-1 rail:flex-none">
            <Item label={label} Icon={Icon} current={id === tab} onClick={() => onTab(id)} />
          </li>
        ))}
        <li className="mt-auto hidden rail:block">
          <Item label="เกี่ยวกับ" Icon={Info} current={false} onClick={onAbout} />
        </li>
      </ul>
    </nav>
  )
}

const Item = ({ label, Icon, current, onClick }: { label: string; Icon: LucideIcon; current: boolean; onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-current={current ? 'page' : undefined} className="group grid w-full justify-items-center gap-0.5 rounded-control py-0.5 text-note leading-tight font-medium aria-[current=page]:font-bold">
    <span className="grid h-7 w-14 max-w-full place-items-center rounded-xl transition-colors group-aria-[current=page]:bg-ink group-aria-[current=page]:text-surface">
      <Icon aria-hidden size={20} strokeWidth={2.25} />
    </span>
    {label}
  </button>
)
