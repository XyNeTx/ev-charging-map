import { useCallback, useEffect, useRef, useState } from 'react'
import type { Locate, Located, LocateProblem } from '../browser/locate.ts'

export type LocateState = { status: 'idle' } | { status: 'busy' } | { status: 'failed'; problem: LocateProblem }

/** หาตำแหน่งเมื่อเรียก start กดซ้ำหรือออกจากหน้าไปแล้ว ผลเก่าไม่ถูกใช้ */
export function useLocate(locate: Locate, onFound: (located: Located) => void) {
  const [state, setState] = useState<LocateState>({ status: 'idle' })
  const current = useRef<symbol>(null)
  const found = useRef(onFound)
  useEffect(() => {
    found.current = onFound
  }, [onFound])
  const cancel = useCallback(() => {
    current.current = null
    setState({ status: 'idle' })
  }, [])
  useEffect(() => cancel, [cancel])
  const run = useCallback(async () => {
    const mine = Symbol('locate')
    current.current = mine
    setState({ status: 'busy' })
    const result = await locate()
    if (current.current !== mine) return
    setState(result.status === 'ok' ? { status: 'idle' } : result)
    if (result.status === 'ok') found.current(result.located)
  }, [locate])
  const start = useCallback(() => void run(), [run])
  return { state, start, cancel }
}
