import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { Station } from '../src/features/stations/domain/schema.ts'
import { stationsAlong } from '../src/features/planning/domain/along.ts'
import { createRouteFinder } from '../src/features/routing/infrastructure/osrm.ts'
import type { RouteOption } from '../src/features/routing/domain/route.ts'
import { beside, northRoute, osmStation, reversed, station } from './builders.ts'

const verified = (...list: Partial<Station>[]) => mergeStations(list.map((s, i) => station({ id: `s${i}`, ...s })), [], new Set())

async function shortest(fixture: string): Promise<RouteOption> {
  const body: unknown = JSON.parse(readFileSync(new URL(`./fixtures/osrm/${fixture}.json`, import.meta.url), 'utf8'))
  const r = await createRouteFinder({ baseUrl: 'https://osrm.test', fetcher: async () => Response.json(body) }).find([0, 0], [0, 0])
  if (r.status !== 'ok' || !r.routes[0]) throw new Error(r.status)
  return r.routes[0]
}

describe('จุดชาร์จตามเส้นทาง', () => {
  test('เรียงตาม กม. ข้ามช่วงย่อยของเส้นทาง และวัดระยะห่างถูก', () => {
    const points = stationsAlong([northRoute(300)], verified(beside(250, 3), beside(99.5), beside(100, -1)))
    expect(points.map((p) => p.station.key)).toEqual(['s1', 's2', 's0'])
    expect(points[0]?.km).toBeCloseTo(99.5, 2)
    expect(points[1]?.offKm).toBeCloseTo(1, 2)
    expect(points[2]?.km).toBeCloseTo(250, 1)
    expect(points[2]?.offKm).toBeCloseTo(3, 2)
  })
  test('เกิน 5 กม. เป็นจุดสำรอง เกิน 10 กม. ไม่นับ', () => {
    const points = stationsAlong([northRoute(100)], verified(beside(10, 4.9), beside(20, 5.1), beside(30, 9.9), beside(40, -9.9), beside(50, 10.1)))
    expect(points.map((p) => p.backup)).toEqual([false, true, true, true])
  })
  test('ซ้ายของทิศที่วิ่งเป็นฝั่งเดียวกัน ขากลับสลับฝั่งและ กม. นับต่อ', () => {
    const go = northRoute(100)
    const points = stationsAlong([go, reversed(go)], verified(beside(30.5, -0.2)))
    expect(points.map((p) => [p.leg, p.side])).toEqual([[0, 'same'], [1, 'opposite']])
    expect(points[1]?.km).toBeCloseTo(169.5, 1)
  })
  test('ไม่ทราบฝั่งเมื่อพิกัดเป็นของสถานที่ ห่างเกิน 1 กม. อยู่ปลายทาง หรือยังไม่ได้ตรวจ', () => {
    const list = [...verified({ ...beside(20, 0.2), coordPrecision: 'venue' }, beside(30, 1.2), beside(100.5, 0.2)), ...mergeStations([], [osmStation(beside(40, 0.2))], new Set())]
    expect(stationsAlong([northRoute(100)], list).map((p) => p.side)).toEqual([null, null, null, null])
  })
  test('ต้นทางเดียวกับปลายทางไม่พัง', () => {
    const at = [100, 14] as const
    const points = stationsAlong([{ geometry: [at, at], distanceKm: 0, ferries: [] }], verified(beside(0, 1)))
    expect(points[0]).toMatchObject({ km: 0, side: null })
  })
  test('เส้นทางจริงลพบุรีไปเพชรบูรณ์และกลับ: จุดข้างถนนอยู่คนละฝั่งในแต่ละขา', async () => {
    const [go, back] = await Promise.all([shortest('lopburi-phetchabun'), shortest('phetchabun-lopburi')])
    const [a, b] = stationsAlong([go, back], verified({ lat: 15.99545307, lng: 101.0656422 }))
    expect(new Set([a?.side, b?.side])).toEqual(new Set(['same', 'opposite']))
    expect((a?.km ?? 0) + (b?.km ?? 0) - go.distanceKm).toBeCloseTo(back.distanceKm, -1)
  })
})
