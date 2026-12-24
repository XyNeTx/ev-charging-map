import { useEffect, useState } from 'react'
import type { RouteOption } from '../../routing/domain/route.ts'
import type { FindClimbs } from '../application/route-climbs.ts'
import type { Climb } from '../domain/climb.ts'

type Done = { legs: readonly RouteOption[]; attempt: number; climbs: Climb[] | null }
export type ClimbLookup = { status: 'idle' | 'loading' | 'failed' } | { status: 'ok'; climbs: Climb[] }

/** หาการขึ้นลงเขาหลังได้เส้นทางแล้ว แผนทางราบใช้ได้ระหว่างรอ legs = null คือไม่ต้องหา */
export function useClimbs(findClimbs: FindClimbs, legs: readonly RouteOption[] | null, attempt: number): ClimbLookup {
  const [done, setDone] = useState<Done | null>(null)
  useEffect(() => {
    if (!legs) return undefined
    let left = false
    const finish = (climbs: Climb[] | null) => {
      if (!left) setDone({ legs, attempt, climbs })
    }
    findClimbs(legs).then(finish, () => finish(null))
    return () => {
      left = true
    }
  }, [findClimbs, legs, attempt])

  if (!legs) return { status: 'idle' }
  if (done?.legs !== legs || done.attempt !== attempt) return { status: 'loading' }
  return done.climbs ? { status: 'ok', climbs: done.climbs } : { status: 'failed' }
}
