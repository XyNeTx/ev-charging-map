'use client'

import dynamic from 'next/dynamic'

/** ไม่ pre-render เพราะค่าเริ่มต้นมาจาก storage ของ browser */
export const PlannerLoader = dynamic(() => import('./planner.tsx'), {
  ssr: false,
  loading: () => (
    <div className="shell">
      <main className="shell-panel px-5 pt-6">
        <h1 className="text-title font-light">จะไปไหน</h1>
        <p className="mt-5 text-muted">กำลังเปิด</p>
      </main>
      <div className="shell-map" />
    </div>
  ),
})
