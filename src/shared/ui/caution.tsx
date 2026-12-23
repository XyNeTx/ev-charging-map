import type { ReactNode } from 'react'

const TONES = { caution: 'bg-caution text-ink border-ink', ok: 'bg-sign text-surface border-surface', danger: 'bg-surface text-danger border-danger' }

/** ป้ายขนมเปียกปูน เป็นภาพประกอบ ความหมายต้องอยู่ในข้อความข้างๆ */
export function Diamond({ tone = 'caution', children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <span aria-hidden className="relative grid size-[1.9em] shrink-0 place-items-center font-bold">
      <span className={`absolute inset-[16%] rotate-45 rounded-[14%] border-3 ${TONES[tone]}`} />
      <span className={`relative ${tone === 'ok' ? 'text-surface' : tone === 'danger' ? 'text-danger' : 'text-ink'}`}>{children}</span>
    </span>
  )
}

export function Caution({ alert = false, children }: { alert?: boolean; children: ReactNode }) {
  return (
    <div role={alert ? 'alert' : undefined} className="flex items-center gap-3 rounded-control border-3 border-caution bg-caution-tint px-3 py-2 text-ink">
      <span className="text-title">
        <Diamond>!</Diamond>
      </span>
      <div className="min-w-0 flex-1 leading-snug">{children}</div>
    </div>
  )
}
