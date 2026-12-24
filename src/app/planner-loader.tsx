'use client'

import dynamic from 'next/dynamic'
import { Opening } from './opening.tsx'

/** ไม่ pre-render เพราะค่าเริ่มต้นมาจาก storage ของ browser */
export const PlannerLoader = dynamic(() => import('./planner.tsx'), {
  ssr: false,
  loading: () => <Opening onRetry={null} />,
})
