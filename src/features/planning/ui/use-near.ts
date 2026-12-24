import { useEffect, useState } from 'react'
import type { LngLat } from '../../../shared/geo/distance.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import type { FindNear, NearList } from '../application/near.ts'

/** null = กำลังหา หาใหม่เมื่อตำแหน่งหรือจุดที่เข้าตัวกรองเปลี่ยน */
export function useNear(findNear: FindNear, at: LngLat | null, stations: readonly MapStation[]): NearList | null {
  const [done, setDone] = useState<{ stations: readonly MapStation[]; result: NearList } | null>(null)
  useEffect(() => {
    if (!at || stations.length === 0) return undefined
    let left = false
    void findNear(at, stations).then((result) => !left && setDone({ stations, result }))
    return () => {
      left = true
    }
  }, [findNear, at, stations])
  if (stations.length === 0) return { list: [], estimated: false }
  return done?.stations === stations ? done.result : null
}
