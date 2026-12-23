import type { MapStation } from '../domain/merge.ts'

export type OperatorApp = { name: string; operators: readonly string[]; appStore: string; googlePlay: string }

const isApple = () => /iPhone|iPad|Macintosh/.test(window.navigator.userAgent)

/** ส่งเฉพาะพิกัดจุดชาร์จ ไม่ส่งต้นทางหรือปลายทางของผู้ใช้ */
export function StationLinks({ station: s, apps }: { station: MapStation; apps: readonly OperatorApp[] }) {
  const at = `${s.lat},${s.lng}`
  const app = apps.find((a) => s.operator !== null && a.operators.includes(s.operator.toLowerCase()))
  const links = [
    { label: 'Google Maps', href: `https://www.google.com/maps/dir/?api=1&destination=${at}` },
    { label: 'Apple Maps', href: `https://maps.apple.com/?daddr=${at}&dirflg=d` },
  ]
  return (
    <div className="grid gap-2">
      <h3 className="text-muted">นำทางไปจุดนี้</h3>
      <div className="grid grid-cols-2 gap-2">
        {links.map(({ label, href }) => (
          <a key={label} href={href} target="_blank" rel="noreferrer" className={LINK}>
            {label}
          </a>
        ))}
      </div>
      {app && (
        <a href={isApple() ? app.appStore : app.googlePlay} target="_blank" rel="noreferrer" className={LINK}>
          {`เปิดแอป ${app.name}`}
        </a>
      )}
    </div>
  )
}

const LINK = 'button-soft grid min-h-13 place-items-center rounded-control px-4 text-center text-name'
