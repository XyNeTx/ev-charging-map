import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: 'วางแผนชาร์จ EV',
  description: 'พิมพ์ต้นทางกับปลายทาง แล้วดูว่าต้องแวะชาร์จที่ไหน',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th">
      <body className="bg-ground text-ink">{children}</body>
    </html>
  )
}
