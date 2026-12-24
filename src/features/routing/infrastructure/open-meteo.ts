import { z } from 'zod'
import type { LngLat } from '../../../shared/geo/distance.ts'
import { fetchJson, ServiceError } from '../../../shared/http/fetch-json.ts'
import type { FindElevations } from '../domain/elevation.ts'

const MAX_PER_REQUEST = 100
/** ละเอียดราว 10 ม. ข้อมูลความสูงละเอียด 90 ม. */
const DECIMALS = 4

type Options = { baseUrl: string; fetcher?: typeof fetch }

/** ความสูงของพื้นดิน ไม่ใช่ผิวถนน สะพานและอุโมงค์จึงคลาดได้ */
export function createElevationFinder({ baseUrl, fetcher }: Options): FindElevations {
  async function ask(points: readonly LngLat[], retry: boolean): Promise<number[]> {
    const url = new URL(baseUrl)
    url.searchParams.set('latitude', points.map((p) => p[1].toFixed(DECIMALS)).join())
    url.searchParams.set('longitude', points.map((p) => p[0].toFixed(DECIMALS)).join())
    try {
      const { elevation } = await fetchJson(url, z.object({ elevation: z.array(z.number()).length(points.length) }), { timeoutMs: 10_000, fetcher })
      return elevation
    } catch (error) {
      // ถูกจำกัดจำนวนครั้งอยู่ ห้ามเรียกซ้ำทันที
      if (retry && !(error instanceof ServiceError && error.failure === 'rate-limited')) return ask(points, false)
      throw error
    }
  }
  return async (points) => {
    const chunks = Array.from({ length: Math.ceil(points.length / MAX_PER_REQUEST) }, (_, i) => points.slice(i * MAX_PER_REQUEST, (i + 1) * MAX_PER_REQUEST))
    return (await Promise.all(chunks.map((chunk) => ask(chunk, true)))).flat()
  }
}
