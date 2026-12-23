import { Navigation } from 'lucide-react'
import type { MapStation } from '../domain/merge.ts'

export type OperatorApp = { name: string; operators: readonly string[]; appStore: string; googlePlay: string }

const isApple = () => /iPhone|iPad|Macintosh/.test(window.navigator.userAgent)

type Props = {
  station: MapStation
  apps: readonly OperatorApp[]
  /** นำทางเป็นปุ่มหลักของหน้า */
  main: boolean
}

/** ส่งเฉพาะพิกัดจุดชาร์จ ไม่ส่งต้นทางหรือปลายทางของผู้ใช้ */
export function StationLinks({ station: s, apps, main }: Props) {
  const at = `${s.lat},${s.lng}`
  const app = apps.find((a) => s.operator !== null && a.operators.includes(s.operator.toLowerCase()))
  return (
    <div className="grid gap-3">
      <a href={`https://www.google.com/maps/dir/?api=1&destination=${at}`} target="_blank" rel="noreferrer" className={main ? 'button-main' : 'button-soft'}>
        <Navigation aria-hidden size={22} />
        นำทางด้วย Google Maps
      </a>
      <div className="flex flex-wrap gap-2.5">
        <a href={`https://maps.apple.com/?daddr=${at}&dirflg=d`} target="_blank" rel="noreferrer" className="button-soft flex-1">
          Apple Maps
        </a>
        {app && (
          <a href={isApple() ? app.appStore : app.googlePlay} target="_blank" rel="noreferrer" className="button-soft flex-1">
            {`เปิดแอป ${app.name}`}
          </a>
        )}
      </div>
    </div>
  )
}
