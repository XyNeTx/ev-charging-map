/** รถมองจากด้านบน หันไปทางขวา เป็นภาพประกอบ */
export function CarTop({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 76 48" aria-hidden className={className}>
      <rect x="3" y="5" width="70" height="36" rx="13" fill="#fff" />
      <path d="M50 8c8 1 11 7 11 15s-3 14-11 15c3-9 3-21 0-30zM20 9c-6 2-8 8-8 14s2 12 8 14c-2-9-2-19 0-28z" fill="#23384a" />
      <path d="M24 8h22l2 4H23zM23 34h25l-2 4H24z" fill="#4d6678" />
      <rect x="25" y="13" width="22" height="20" rx="4" fill="#e6eaed" />
      <path d="M66 9l5 4v5l-5-2zM66 37l5-4v-5l-5 2z" className="fill-caution" />
      <path d="M5 11h3v7H5zM5 28h3v7H5z" className="fill-danger" />
    </svg>
  )
}
