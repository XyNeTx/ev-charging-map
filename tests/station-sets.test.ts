import { afterEach, describe, expect, test, vi } from 'vitest'
import boundary from '../data/thailand-boundary.json'
import { GET as getAll } from '../src/app/api/admin/stations/route.ts'
import { POST } from '../src/app/api/admin/ev-station-external/route.ts'
import { GET } from '../src/app/api/stations/route.ts'
import { importExternal, restoreSet, saveSets } from '../src/features/stations/application/save-sets.ts'
import { mapStations, publicSetsSchema, toPublic, type StationSets } from '../src/features/stations/domain/sets.ts'
import { loadStations } from '../src/features/stations/infrastructure/stations-api.ts'
import { boundarySchema } from '../src/shared/geo/boundary.ts'
import { candidate, osmStation, station, stationSets } from './builders.ts'

const { rings } = boundarySchema.parse(boundary)
const now = new Date('2026-12-24T00:00:00Z')
const outside = { id: 'ext/x', name: 'x', operator: null, lat: 14.2, lng: 100.65, chargers: [], openHours: null, source: 'https://example.com/ที่มาภายใน', updatedAt: now.toISOString() }
const base = stationSets()
const sets = stationSets({
  checked: [station()],
  candidates: [candidate({ osmId: 'node/9', status: 'rejected', reason: 'เหตุผลภายใน' })],
  osm: { ...base.osm, stations: [osmStation({ osmId: 'node/9', lat: 16.42, lng: 101.16 })] },
  places: { ...base.places, stations: [['test-a', 'mall', true, []]] },
  external: [outside],
})

const store = (saved = true) => ({ read: vi.fn(), save: vi.fn(() => Promise.resolve(saved)) })
const ask = async (authorization?: string) => (await getAll(new Request('https://example.com', { headers: authorization === undefined ? {} : { authorization } }))).status

const input = (lat: number, lng = 100.65) => [{ name: 'จุดใหม่', operator: 'เจ้าใหม่', lat, lng, source: 'https://example.com/n', chargers: [], openHours: null }]
const open = () => ({ read: vi.fn(() => Promise.resolve({ version: 3, sets })), save: vi.fn(() => Promise.resolve(true)) })
const past = (old: Partial<StationSets> | null) => ({ ...open(), readOld: vi.fn(() => Promise.resolve(old)) })
const send = (key: string, body: string) => POST(new Request('https://example.com', { method: 'POST', headers: { authorization: `Bearer ${key}` }, body }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('ชุดสาธารณะไม่มีจุดรอตรวจและที่มาภายใน แต่ยังซ่อนจุด OSM ที่ตัดทิ้ง', () => {
  const shown = toPublic(sets)
  expect(JSON.stringify(publicSetsSchema.parse(shown))).not.toMatch(/เหตุผลภายใน|ที่มาภายใน/)
  expect(mapStations(shown)).toMatchObject([{ key: 'test-a', place: 'mall' }, { key: 'ext/x' }])
})

describe('บันทึกลง DB', () => {
  test('ข้อมูลผิดไม่เขียน', async () => {
    const db = store()
    await expect(saveSets(db, { version: 3, sets }, { checked: [station(), station()] }, rings, now)).rejects.toThrow('id ซ้ำ test-a')
    await expect(saveSets(db, { version: 3, sets }, { external: [{ ...outside, lat: 11.56, lng: 104.92 }] }, rings, now)).rejects.toThrow('นอกประเทศไทย')
    expect(db.save).not.toHaveBeenCalled()
  })
  test('ผ่านแล้วเขียนเฉพาะชุดที่เปลี่ยน และบอกเมื่อมีคนแก้ก่อน', async () => {
    const db = store()
    await saveSets(db, { version: 3, sets }, { checked: [] }, rings, now)
    expect(db.save).toHaveBeenCalledWith({ checked: [] }, 3)
    await expect(saveSets(store(false), { version: 3, sets }, { checked: [] }, rings, now)).rejects.toThrow('มีการแก้ DB')
  })
})

describe('ย้อนรุ่น', () => {
  test('บันทึกเฉพาะชุดนั้นเป็นรุ่นใหม่', async () => {
    const db = past({ external: [] })
    expect(await restoreSet(db, 1, rings, now)).toBe('external')
    expect(db.save).toHaveBeenCalledWith({ external: [] }, 3)
  })
  test('รุ่นที่ไม่มีหรือข้อมูลผิดไม่เขียน', async () => {
    const [gone, bad] = [past(null), past({ checked: [station(), station()] })]
    await expect(restoreSet(gone, 9, rings, now)).rejects.toThrow('ไม่พบรุ่น 9')
    await expect(restoreSet(bad, 1, rings, now)).rejects.toThrow('id ซ้ำ test-a')
    expect([gone.save.mock.calls, bad.save.mock.calls]).toEqual([[], []])
  })
})

describe('นำเข้าจุดภายนอก', () => {
  test('โหมดลองตรวจเหมือนจริงแต่ไม่เขียน ส่งจริงเขียนเฉพาะจุดภายนอก', async () => {
    const db = open()
    expect((await importExternal(db, input(14.5), rings, now, true)).added).toHaveLength(1)
    await expect(importExternal(db, input(11.56, 104.92), rings, now, true)).rejects.toThrow('นอกประเทศไทย')
    expect(db.save).not.toHaveBeenCalled()
    await importExternal(db, input(14.5), rings, now, false)
    expect(db.save).toHaveBeenCalledWith({ external: [outside, expect.objectContaining({ name: 'จุดใหม่' })] }, 3)
  })
  test('ไม่มีอะไรใหม่ไม่เขียน', async () => {
    const db = open()
    await importExternal(db, [{ ...input(14.2)[0]!, operator: null }], rings, now, false)
    expect(db.save).not.toHaveBeenCalled()
  })
  test('API ต้องมี key สำหรับเขียน ใช้ key อ่านแทนไม่ได้ และบอกจุดที่ผิด', async () => {
    vi.stubEnv('STATIONS_CHECK_KEY', 'read-key')
    vi.stubEnv('STATIONS_WRITE_KEY', 'write-key')
    expect((await send('read-key', '[]')).status).toBe(401)
    const bad = await send('write-key', '[{"name":"x"}]')
    expect([bad.status, await bad.text()]).toEqual([422, expect.stringContaining('[0].lat')])
    expect((await send('write-key', JSON.stringify(Array(501).fill(input(14.5)[0])))).status).toBe(413)
  })
})

describe('API', () => {
  test('ต่อ DB ไม่ได้ตอบ 503 และไม่เผยรหัสผ่าน', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const url of ['', 'ไม่ใช่-url-secret']) {
      vi.stubEnv('DATABASE_URL', url)
      const res = await GET()
      expect(res.status).toBe(503)
      expect(JSON.stringify(log.mock.calls) + (await res.text())).not.toContain('secret')
    }
  })
  test('ข้อมูลดิบต้องมี key ถูกต้อง และปิดเมื่อไม่ได้ตั้ง key', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubEnv('DATABASE_URL', '')
    vi.stubEnv('STATIONS_CHECK_KEY', '')
    expect(await ask('Bearer ')).toBe(401)
    vi.stubEnv('STATIONS_CHECK_KEY', 'test-key')
    expect([await ask(), await ask('Bearer wrong'), await ask('Bearer test-key')]).toEqual([401, 401, 503])
  })
})

describe('โหลดในเครื่องผู้ใช้', () => {
  const url = new URL('https://example.com/api/stations')
  const load = () => loadStations(url, new AbortController().signal)
  test('API ล่มใช้ชุดที่เคยโหลด ไม่มีเลยจึงผิดพลาด', async () => {
    let kept: Response | undefined
    vi.stubGlobal('caches', { match: () => Promise.resolve(kept?.clone()), open: () => Promise.resolve({ put: (_: URL, res: Response) => ((kept = res), Promise.resolve()) }) })
    const online = vi.fn(() => Promise.resolve(Response.json({ error: 'unavailable' }, { status: 503 })))
    vi.stubGlobal('fetch', online)
    await expect(load()).rejects.toThrow()
    online.mockResolvedValueOnce(Response.json(toPublic(sets)))
    expect((await load()).kept).toBe(false)
    const found = await load()
    expect(found).toMatchObject({ sets: toPublic(sets), kept: true })
    expect(found.kept && found.keptAt).toMatch(/^\d{4}-/)
  })
})
