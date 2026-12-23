import { useEffect, useState } from 'react'
import { ServiceError, type FetchFailure } from '../../../shared/http/fetch-json.ts'
import type { Place } from '../../places/domain/schema.ts'
import type { FindRoutes, RouteResult } from '../../routing/domain/route.ts'

export type Lookup = { status: 'idle' | 'loading' } | { status: 'failed'; failure: FetchFailure } | RouteResult

/** หาเส้นทางใหม่เมื่อสถานที่เปลี่ยน ผลเก่าที่มาช้าไม่ทับผลใหม่ เพราะเทียบ key ก่อนใช้ */
export function useRoutes(findRoutes: FindRoutes, from: Place | null, to: Place | null, attempt: number): Lookup {
  const [done, setDone] = useState<{ key: string; lookup: Lookup } | null>(null)
  const key = from && to ? [...from.at, ...to.at, attempt].join() : null
  const [fromLng, fromLat] = from?.at ?? []
  const [toLng, toLat] = to?.at ?? []

  useEffect(() => {
    if (key === null || fromLng === undefined || fromLat === undefined || toLng === undefined || toLat === undefined) return undefined
    let left = false
    findRoutes([fromLng, fromLat], [toLng, toLat]).then(
      (lookup) => !left && setDone({ key, lookup }),
      (error: unknown) => !left && setDone({ key, lookup: { status: 'failed', failure: error instanceof ServiceError ? error.failure : 'bad-response' } }),
    )
    return () => {
      left = true
    }
  }, [findRoutes, key, fromLng, fromLat, toLng, toLat])

  if (key === null) return { status: 'idle' }
  return done?.key === key ? done.lookup : { status: 'loading' }
}
