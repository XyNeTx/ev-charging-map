import type { Metadata } from 'next'
import { Kanit } from 'next/font/google'
import type { ReactNode } from 'react'
import './globals.css'

const kanit = Kanit({ weight: ['400', '500', '600', '700'], subsets: ['thai', 'latin'], variable: '--font-kanit' })

export const metadata: Metadata = {
  title: 'วางแผนชาร์จ EV',
  description: 'พิมพ์ต้นทางกับปลายทาง แล้วดูว่าต้องแวะชาร์จที่ไหน',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th" className={kanit.variable}>
      <body className="bg-sky text-ink">{children}</body>
    </html>
  )
}
