import { Images, Navigation } from 'lucide-react'
import { Fold } from '../../../shared/ui/fold.tsx'
import { brandOf } from '../domain/brand.ts'
import type { MapStation } from '../domain/merge.ts'

export type OperatorApp = { brand: string; name: string; /** เปิดตัวแอปเลย null = ไม่รู้ลิงก์ */ open: string | null; appStore: string; googlePlay: string }

const isApple = () => /iPhone|iPad|Macintosh/.test(window.navigator.userAgent)
// shortcut: ลิงก์เปิดแอปตรวจกับ iPhone เท่านั้น Android ยังไปหน้าร้านแอป, เพิ่มเมื่อลองบน Android แล้ว
const canOpenApp = () => /iPhone|iPad/.test(window.navigator.userAgent)

/** เปิดดูที่ชาร์จรอบพิกัดนั้น ผู้ใช้ดูของจริงเอง เราคัดลอกมาไม่ได้ */
const LOOK_FOR = 'EV+charging+station'

/** ส่งเฉพาะพิกัดจุดชาร์จ ไม่ส่งต้นทางหรือปลายทางของผู้ใช้ main = เป็นปุ่มหลักของหน้า */
export const NavigateLink = ({ station: s, main }: { station: MapStation; main: boolean }) => (
  <a href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`} target="_blank" rel="noreferrer" className={main ? 'button-main' : 'button-soft'}>
    <Navigation aria-hidden size={20} />
    นำทางด้วย Google Maps
  </a>
)

/** แอปอื่นที่เปิดดูจุดนี้ได้ ส่งเฉพาะพิกัดจุดชาร์จเช่นกัน */
export function StationLinks({ station: s, apps }: { station: MapStation; apps: readonly OperatorApp[] }) {
  const at = `${s.lat},${s.lng}`
  const brand = brandOf(s)
  const app = apps.find((a) => a.brand === brand)
  const open = app && canOpenApp() ? app.open : null
  const store = app && (isApple() ? { name: 'App Store', url: app.appStore } : { name: 'Google Play', url: app.googlePlay })
  return (
    <Fold title={`${app ? `แอป ${app.name} ` : ''}Apple Maps และรูปรีวิว`}>
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2.5">
          <a href={`https://maps.apple.com/?daddr=${at}&dirflg=d`} target="_blank" rel="noreferrer" className="button-soft flex-1">
            Apple Maps
          </a>
          {app && (
            <a href={open ?? store?.url} target={open === null || open.startsWith('https:') ? '_blank' : undefined} rel="noreferrer" className="button-soft flex-1">
              {open === null ? `ดู ${app.name} ใน ${store?.name}` : `เปิดแอป ${app.name}`}
            </a>
          )}
        </div>
        {app && open !== null && (
          <a href={store?.url} target="_blank" rel="noreferrer" className="-mt-1 inline-flex min-h-11 items-center self-start text-note underline">
            {`ยังไม่มีแอป ${app.name} โหลดจาก ${store?.name}`}
          </a>
        )}
        <a href={`https://www.google.com/maps/search/${LOOK_FOR}/@${at},18z`} target="_blank" rel="noreferrer" className="button-soft">
          <Images aria-hidden size={20} className="shrink-0" />
          ดูรูปและรีวิวใน Google Maps
        </a>
      </div>
    </Fold>
  )
}
