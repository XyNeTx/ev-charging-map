import type { LngLat } from '../geo/distance.ts'

/** ตำแหน่งจาก GPS ห้ามใส่ URL หรือ log และห้ามเก็บลง storage เว้นแต่ผู้ใช้กดเก็บแผนเอง */
export type Located = { at: LngLat; accuracyM: number }
export type LocateProblem = { kind: 'denied' | 'unavailable' | 'timeout' | 'old' } | { kind: 'inaccurate'; accuracyM: number }
export type Locate = () => Promise<{ status: 'ok'; located: Located } | { status: 'failed'; problem: LocateProblem }>

const MAX_ACCURACY_M = 500
const MAX_AGE_MS = 60_000
const TIMEOUT_MS = 15_000
/** รหัสใน GeolocationPositionError */
const CODES = { 1: 'denied', 3: 'timeout' } as const

/** เรียกเมื่อผู้ใช้กดปุ่มเท่านั้น เพราะ browser จะถามสิทธิ์ ตำแหน่งที่คลาดหรือเก่าเกินไปถือว่าไม่ได้ จะได้ไม่ถูกนำไปคำนวณ */
export function createLocator(geolocation: () => Pick<Geolocation, 'getCurrentPosition'> = () => window.navigator.geolocation): Locate {
  return () =>
    new Promise((resolve) => {
      const fail = (problem: LocateProblem) => resolve({ status: 'failed', problem })
      geolocation().getCurrentPosition(
        ({ coords: { longitude, latitude, accuracy }, timestamp }) => {
          if (Date.now() - timestamp > MAX_AGE_MS) fail({ kind: 'old' })
          else if (accuracy > MAX_ACCURACY_M) fail({ kind: 'inaccurate', accuracyM: accuracy })
          else resolve({ status: 'ok', located: { at: [longitude, latitude], accuracyM: accuracy } })
        },
        ({ code }) => fail({ kind: code === 1 || code === 3 ? CODES[code] : 'unavailable' }),
        { enableHighAccuracy: true, timeout: TIMEOUT_MS, maximumAge: 0 },
      )
    })
}

/** ผู้ใช้เคยอนุญาตไว้แล้ว หาตำแหน่งได้โดย browser ไม่ถามอีก บอกไม่ได้ถือว่ายังไม่อนุญาต */
export async function locationGranted(): Promise<boolean> {
  try {
    return (await window.navigator.permissions.query({ name: 'geolocation' })).state === 'granted'
  } catch {
    return false
  }
}
