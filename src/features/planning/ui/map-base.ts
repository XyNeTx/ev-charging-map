import type { Bounds } from '../../../shared/geo/track.ts'

export const THAILAND: Bounds = [97.3, 5.6, 105.7, 20.5]
/** ตัว build ย้ายไฟล์ของไลบรารี ค่าเริ่มต้นจึงหา worker ไม่เจอ */
export const WORKER_URL = new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href

/** MapLibre ใช้ CSS variable ไม่ได้ จึงอ่านค่า token ตอนเปิดแผนที่ */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim()
export const readColors = () => ({ ground: token('ground'), sky: token('sky'), surface: token('surface'), sign: token('sign'), unsure: token('unsure'), caution: token('caution'), control: token('control'), ink: token('ink'), info: token('info') })
export type MapColors = ReturnType<typeof readColors>

type StyledMap = { getLayer: (id: string) => unknown; setPaintProperty: (id: string, name: 'background-color' | 'fill-color', value: string) => unknown }

/** ใช้สีพื้นและน้ำของเรา */
export function paintBase(map: StyledMap, color: MapColors) {
  if (map.getLayer('background')) map.setPaintProperty('background', 'background-color', color.ground)
  if (map.getLayer('water')) map.setPaintProperty('water', 'fill-color', color.sky)
}
