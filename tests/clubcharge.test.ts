import { describe, expect, test, vi } from 'vitest'
import { GET } from '../src/app/api/stations/route.ts'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { ClubStation } from '../src/features/stations/domain/schema.ts'
import { canAdd, canPlan } from '../src/features/stations/domain/usable.ts'
import { clubResponseSchema, convertClub } from '../src/features/stations/infrastructure/clubcharge.ts'
import { dataDate, pinText } from '../src/features/stations/ui/labels.ts'
import { beside, osmStation, station } from './builders.ts'

const convert = (...rows: Record<string, string>[]) => convertClub(clubResponseSchema.parse({ stations: rows.map((r) => ({ name: 'ทดสอบ', lat: '14.1', lng: '100.1', ...r })) }))

describe('แปลงข้อมูล ClubCharge', () => {
  test('ข้อความเป็นตัวเลข ค่าว่างเป็นไม่รู้', () => {
    expect(convert({ name: ' HUB PTT  ทดสอบ ', kW: '180', availableslot: '8' }, { lat: '14.2', kW: '' })).toEqual([
      { id: 'clubcharge/14.1,100.1', name: 'HUB PTT ทดสอบ', operator: 'EV Station PluZ', lat: 14.1, lng: 100.1, kw: 180, count: 8 },
      { id: 'clubcharge/14.2,100.1', name: 'ทดสอบ', operator: null, lat: 14.2, lng: 100.1, kw: null, count: null },
    ])
  })
  test('ตัดจุดที่ยังไม่เปิด ไม่มีพิกัด และพิกัดซ้ำ', () => {
    expect(convert({ name: 'Coming soon Elexa - ทดสอบ' }, { lat: '' }, {}, {})).toHaveLength(1)
  })
  test('ผู้ให้บริการดูจากคำขึ้นต้น ไม่ใช่ชื่อปั๊ม', () => {
    expect(convert({ name: 'iGreen+ ปตท. ทดสอบ' })[0]?.operator).toBe('iGreen+')
  })
  test('ค่าที่อ่านไม่ได้ต้องหยุด ไม่ใช่ข้าม', () => {
    expect(() => convert({ kW: '120 kW' })).toThrow()
    expect(() => convert({ lat: '100.1', lng: '14.1' })).toThrow()
    expect(() => clubResponseSchema.parse({ stations: [] })).toThrow()
  })
})

const club = (over: Partial<ClubStation> = {}): ClubStation => ({ id: 'clubcharge/a', name: 'HUB PTT ทดสอบ', operator: 'EV Station PluZ', ...beside(10), kw: 180, count: 6, ...over })
const merge = (stations: ClubStation[], own = [station({ operator: 'PTT', ...beside(50) })], osm = [osmStation(beside(60))]) =>
  mergeStations(own, osm, new Set(), [], { importedAt: '2026-12-24T05:00:00.000Z', stations })

describe('รวมจุดจาก ClubCharge', () => {
  test('ที่เดียวกันใช้ข้อมูลเดิม ไม่ว่าจากจุดที่ตรวจแล้วหรือ OSM', () => {
    expect(merge([club(beside(50.2)), club({ id: 'clubcharge/b', operator: null, name: 'ทดสอบ', ...beside(60.1) })]).map((s) => s.key)).toEqual(['test-a', 'node/1'])
  })
  test('จุดใหม่บอกกำลังตู้และที่มา ผู้ใช้เพิ่มเองได้แต่แผนไม่เลือกให้ แม้เป็น PluZ', () => {
    const s = merge([club()]).find((x) => x.key === 'clubcharge/a')!
    expect(s).toMatchObject({ verified: false, access: null })
    expect(pinText(s)).toBe('ตู้ 180 kW · 6 หัว')
    expect(dataDate(s)).toBe('จาก ClubCharge ดึงมา 24 ธ.ค. 2026')
    expect([canPlan(s, 'CCS2'), canAdd(s, 'CCS2')]).toEqual([false, true])
  })
})

describe('/api/stations', () => {
  test('ยังไม่ต่อ DB ตอบรายการว่าง', async () => {
    vi.stubEnv('DATABASE_URL', '')
    const res = await GET()
    expect([res.status, await res.json()]).toEqual([200, { importedAt: null, stations: [] }])
    vi.unstubAllEnvs()
  })
  test('DB ผิดพลาดตอบ 503 และไม่เผยรหัสผ่านใน log', async () => {
    vi.stubEnv('DATABASE_URL', 'ไม่ใช่-url-secret')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await GET()
    expect(res.status).toBe(503)
    expect(JSON.stringify(log.mock.calls) + (await res.text())).not.toContain('secret')
    log.mockRestore()
    vi.unstubAllEnvs()
  })
})
