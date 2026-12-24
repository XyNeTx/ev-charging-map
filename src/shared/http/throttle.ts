import { ServiceError } from './fetch-json.ts'

/** คืนฟังก์ชันรอคิว ให้แต่ละงานเริ่มห่างกันอย่างน้อย gapMs งานที่ถูกยกเลิกระหว่างรอไม่กินคิว */
export function createThrottle(gapMs: number): (signal: AbortSignal) => Promise<void> {
  // ไม่ใช้ Date.now เพราะตั้งนาฬิกาเครื่องถอยหลังแล้วคิวจะค้าง
  let last = -Infinity
  return async function wait(signal) {
    for (;;) {
      if (signal.aborted) throw new ServiceError('aborted')
      const left = last + gapMs - performance.now()
      if (left <= 0) break
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer)
          signal.removeEventListener('abort', done)
          resolve()
        }
        const timer = setTimeout(done, left)
        signal.addEventListener('abort', done, { once: true })
      })
    }
    last = performance.now()
  }
}
