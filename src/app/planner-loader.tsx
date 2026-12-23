'use client'

import dynamic from 'next/dynamic'

/** ไม่ pre-render เพราะค่าเริ่มต้นมาจาก storage ของ browser */
export const PlannerLoader = dynamic(() => import('./planner.tsx'), {
  ssr: false,
  loading: () => (
    <main className="mx-auto min-h-dvh max-w-[37.5rem] bg-surface px-5 pt-6">
      <h1 className="text-title font-light">จะไปไหน</h1>
      <p className="mt-5 text-muted">กำลังเปิด</p>
    </main>
  ),
})
