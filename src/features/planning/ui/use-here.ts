import { useEffect, useState } from 'react'
import type { Locate, Located } from '../../../shared/browser/locate.ts'
import type { LngLat } from '../../../shared/geo/distance.ts'
import { useLocate } from '../../../shared/ui/use-locate.ts'
import type { Place } from '../../places/domain/schema.ts'

export const missBy = (accuracyM: number) => `คลาดราว ${Math.ceil(accuracyM)} ม.`

const placeOf = ({ at, accuracyM }: Located): Place => ({ name: 'ตำแหน่งของฉัน', detail: missBy(accuracyM), at, accuracyM })

/** ที่ที่ใช้หาจุดใกล้ฉัน เคยอนุญาตไว้แล้วจึงหาให้เองตอนเปิดเว็บ ไม่เคยต้องกดก่อน */
export function useHere(locate: Locate, locationGranted: () => Promise<boolean>) {
  const [here, setHere] = useState<Place | null>(null)
  const { state, start, cancel } = useLocate(locate, (located) => setHere(placeOf(located)))
  useEffect(() => {
    let left = false
    void locationGranted().then((granted) => granted && !left && start())
    return () => {
      left = true
    }
  }, [locationGranted, start])
  /** ล้างที่เดิมก่อน หาใหม่ไม่สำเร็จแล้วจะได้ไม่เหลือรายการของที่เก่า */
  function find() {
    setHere(null)
    start()
  }
  function pickAt(at: LngLat) {
    cancel()
    setHere({ name: 'จุดที่เลือกบนแผนที่', detail: '', at })
  }
  return { here, locating: state, find, pickAt }
}
