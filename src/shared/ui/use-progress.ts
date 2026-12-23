import { useEffect, useState } from 'react'
import { useReducedMotion } from './use-reduced-motion.ts'

/** 0 ถึง 1 ตามเวลา เริ่มใหม่เมื่อ key เปลี่ยน แต่ละ key เล่นครั้งเดียว ปิด animation ไว้ = 1 ทันที */
export function useProgress(key: string, durationMs: number): number {
  const reduced = useReducedMotion()
  const [played, setPlayed] = useState<readonly string[]>([])
  const [running, setRunning] = useState({ key: '', value: 0 })
  const done = reduced || played.includes(key)
  useEffect(() => {
    if (done) return undefined
    let frame = 0
    let start: number | null = null
    const step = (now: number) => {
      start ??= now
      const value = (now - start) / durationMs
      if (value >= 1) {
        setPlayed((p) => [...p, key])
        return
      }
      setRunning({ key, value })
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [key, durationMs, done])
  if (done) return 1
  return running.key === key ? running.value : 0
}
