import { useEffect, type RefObject } from 'react'
import { useReducedMotion } from './use-media.ts'

/** แสงบนป้าย (.sign) ใน element นี้กวาดตามนิ้วและการเลื่อน */
export function useSheen(area: RefObject<HTMLElement | null>) {
  const reduced = useReducedMotion()
  useEffect(() => {
    const element = area.current
    if (!element || reduced) return undefined
    const shine = (percent: number) => element.style.setProperty('--sheen', `${percent - 40}%`)
    const move = (e: PointerEvent) => shine((e.clientX / window.innerWidth) * 80)
    const scroll = () => shine((element.scrollTop * 0.35) % 80)
    element.addEventListener('pointermove', move)
    element.addEventListener('scroll', scroll, { passive: true })
    return () => {
      element.removeEventListener('pointermove', move)
      element.removeEventListener('scroll', scroll)
    }
  }, [area, reduced])
}
