'use client'

import dynamic from 'next/dynamic'

/** ไม่ pre-render เพราะค่าเริ่มต้นมาจาก storage ของ browser */
export const PlannerLoader = dynamic(() => import('./planner.tsx'), {
  ssr: false,
  loading: () => (
    <main className="scenery min-h-dvh">
      <div aria-hidden className="gantry" />
      <h1 className="p-6 text-title font-semibold">กำลังเปิด</h1>
    </main>
  ),
})
