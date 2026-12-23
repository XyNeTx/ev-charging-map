import type { Metadata } from 'next'
import { Prompt } from 'next/font/google'
import type { ReactNode } from 'react'
import './globals.css'

const prompt = Prompt({ weight: ['300', '400', '500'], subsets: ['thai', 'latin'], variable: '--font-prompt' })

export const metadata: Metadata = {
  title: 'วางแผนชาร์จ EV',
  description: 'พิมพ์ต้นทางกับปลายทาง แล้วดูว่าต้องแวะชาร์จที่ไหน',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th" className={prompt.variable}>
      <body className="bg-ground text-body text-ink">{children}</body>
    </html>
  )
}
