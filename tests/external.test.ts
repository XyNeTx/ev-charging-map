import { describe, expect, test } from 'vitest'
import { mergeStations } from '../src/features/stations/domain/merge.ts'
import type { ExternalStation } from '../src/features/stations/domain/schema.ts'
import { addExternal, replaceSource } from '../src/features/stations/domain/external.ts'
import { parseExternal } from '../src/features/stations/infrastructure/external-file.ts'
import { canAdd, canPlan, canUse, isAcOnly, isConfirmed, needsCheck } from '../src/features/stations/domain/usable.ts'
import { feedSchema, convertFeed } from '../src/features/stations/infrastructure/station-feed.ts'
import { dataDate, pinText, stationWarnings } from '../src/features/stations/ui/labels.ts'
import { beside, candidate, osmStation, station, stationSets } from './builders.ts'

const now = new Date('2026-12-24T05:00:00.000Z')
const from = { openHours: null, source: 'https://feed.example', updatedAt: now.toISOString() }
const convert = (...rows: Record<string, string>[]) => convertFeed(feedSchema.parse({ stations: rows.map((r) => ({ name: 'ทดสอบ', lat: '14.1', lng: '100.1', ...r })) }), from.source, now)

describe('แปลงข้อมูลจากแหล่งภายนอก', () => {
  test('ข้อความเป็นตัวเลข ค่าว่างเป็นไม่รู้', () => {
    expect(convert({ name: ' HUB PTT  ทดสอบ ', kW: '180', availableslot: '8' }, { lat: '14.2', kW: '' })).toEqual([
      { id: 'feed/14.1,100.1', name: 'HUB PTT ทดสอบ', operator: 'EV Station PluZ', lat: 14.1, lng: 100.1, chargers: [{ type: 'DC', connector: null, kw: null, cabinetKw: 180, count: 8 }], ...from },
      { id: 'feed/14.2,100.1', name: 'ทดสอบ', operator: null, lat: 14.2, lng: 100.1, chargers: [], ...from },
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
    expect(() => feedSchema.parse({ stations: [] })).toThrow()
  })
})

const cabinet: ExternalStation['chargers'] = [{ type: 'DC', connector: null, kw: null, cabinetKw: 180, count: 6 }]
const ext = (over: Partial<ExternalStation> = {}): ExternalStation => ({ id: 'feed/a', name: 'HUB PTT ทดสอบ', operator: 'EV Station PluZ', ...beside(10), chargers: cabinet, ...from, ...over })
const merge = (stations: ExternalStation[], own = [station({ operator: 'PTT', ...beside(50) })], osm = [osmStation(beside(60))]) => mergeStations(own, osm, new Set(), [], stations)

describe('รวมจุดภายนอก', () => {
  test('ที่เดียวกันใช้ข้อมูลเดิม ไม่ว่าจากจุดที่ตรวจแล้วหรือ OSM', () => {
    expect(merge([ext(beside(50.2)), ext({ id: 'feed/b', operator: null, name: 'ทดสอบ', ...beside(60.1) })]).map((s) => s.key)).toEqual(['test-a', 'node/1'])
  })
  test('จุดที่ระบุว่าเป็นคนละแห่ง ขึ้นหมุดของตัวเอง และจุดเดิมไม่ยืมหัว', () => {
    const own = [station({ operator: 'EV Station PluZ', chargers: [], ...beside(50) })]
    const near = (id: string) => merge([ext({ id, ...beside(50.05) })], own, []).map((s) => [s.key, s.chargers.length])
    expect(near('ext/14.735639,100.102898/PEAVOLTA')).toEqual([['test-a', 0], ['ext/14.735639,100.102898/PEAVOLTA', 1]])
    expect(near('feed/a')).toEqual([['test-a', 1]])
  })
  test('นับเป็นยืนยันแล้วและแผนเลือกได้ แต่ชนิดหัวที่ไม่รู้ยังต้องเตือน', () => {
    const [unknown, ccs2] = [ext(), ext({ chargers: [{ type: 'DC', connector: 'CCS2', kw: 120, count: 2 }] })].map((s) => merge([s]).find((x) => x.key === 'feed/a')!)
    expect(unknown).toMatchObject({ verified: false, access: null })
    expect(pinText(unknown!)).toBe('ตู้ 180 kW · 6 หัว')
    expect(dataDate(unknown!)).toBe('จากแหล่งภายนอก อัปเดต 24 ธ.ค. 2026')
    expect([isConfirmed(unknown!), canUse(unknown!, 'CCS2'), canPlan(unknown!, 'CCS2'), needsCheck(unknown!, 'CCS2')]).toEqual([true, false, true, true])
    expect(stationWarnings(unknown!, 'CCS2')).toEqual(['ไม่แน่ใจว่าคนทั่วไปใช้ได้', 'หัว DC น่าจะเป็น CCS2 แต่ยังไม่ยืนยันรายสาขา เช็กในแอปก่อนไป'])
    expect([canUse(ccs2!, 'CCS2'), needsCheck(ccs2!, 'CCS2')]).toEqual([true, false])
  })
  test('เจ้าที่ไม่มีสถิติชนิดหัว แผนไม่เลือกให้ แต่ผู้ใช้เพิ่มเองได้', () => {
    const [s] = merge([ext({ operator: 'iGreen+', name: 'iGreen+ ทดสอบ' })]).filter((x) => x.key === 'feed/a')
    expect([canPlan(s!, 'CCS2'), canAdd(s!, 'CCS2')]).toEqual([false, true])
  })
})

const only = (operator: string | null, chargers: ExternalStation['chargers']) => merge([ext({ operator, name: 'ทดสอบ', chargers })], [], [])[0]!
const types = (s: ReturnType<typeof only>) => s.chargers.map((c) => c.connector)

describe('ชนิดหัวจากสถิติของเครือข่าย', () => {
  const dc = { type: 'DC' as const, connector: null, kw: 120, count: 2 }
  const ac = { type: 'AC' as const, connector: null, kw: 22, count: 1 }

  test('เครือข่ายที่ไม่มี CHAdeMO ได้ CCS2 แต่ยังเตือนให้เช็ก', () => {
    const got = only('SPARK EV', [dc])
    expect(got).toMatchObject({ chargers: [{ ...dc, connector: 'CCS2' }], networkConnector: true, caution: 'ชนิดหัวมาจากสถิติของผู้ให้บริการ ไม่ใช่รายสาขา เช็กในแอปก่อนไป' })
    expect([canUse(got, 'CCS2'), needsCheck(got, 'CCS2')]).toEqual([true, true])
  })
  test('เครือข่ายที่มี CHAdeMO แม้หัวเดียว ได้แค่ชนิดหัว AC', () => {
    const got = only('EV Station PluZ', [dc, ac])
    expect(types(got)).toEqual([null, 'Type2'])
    expect(got).toMatchObject({ networkConnector: true, caution: null })
  })
  test('ไม่อยู่ในสถิติไม่เติม และไม่ทับชนิดที่รู้แล้ว', () => {
    expect([types(only('iGreen+', [dc, ac])), types(only(null, [dc]))]).toEqual([[null, null], [null]])
    const known = only('EA Anywhere', [{ ...dc, connector: 'CHAdeMO' }])
    expect(types(known)).toEqual(['CHAdeMO'])
    expect(known.networkConnector).toBeUndefined()
  })
})

const pluz = (id: string, km: number, over = {}) => station({ id, name: id, operator: 'EV Station PluZ', access: null, chargers: [], ...beside(km), ...over })
const find = (list: ReturnType<typeof merge>, key: string) => list.find((s) => s.key === key)!

describe('ยืมกำลังไฟจากจุดภายนอกที่ซ้ำ', () => {
  test('จุดที่ไม่มีข้อมูลหัวได้กำลังไฟ แต่ไม่ได้ชนิดหัว', () => {
    const got = find(merge([ext({ ...beside(50), chargers: [{ type: 'DC', connector: 'CCS2', kw: null, cabinetKw: 180, count: 6 }, { type: 'AC', connector: 'Type2', kw: 22, count: 1 }] })], [pluz('test-a', 50)]), 'test-a')
    expect(got.chargers).toEqual([...cabinet, { type: 'AC', connector: 'Type2', kw: 22, count: 1 }])
    expect(got).toMatchObject({ caution: null, outsidePower: true })
    expect([canUse(got, 'CCS2'), canPlan(got, 'CCS2')]).toEqual([false, true])
  })
  test('จุดที่รู้แค่หัว AC ได้หัว DC เพิ่ม จึงไม่ถูกซ่อนเหมือนมีแต่ AC', () => {
    const ac = { type: 'AC' as const, connector: 'Type2' as const, kw: 22, count: 1 }
    const got = find(merge([ext(beside(50))], [pluz('test-a', 50, { chargers: [ac] })]), 'test-a')
    expect(got).toMatchObject({ chargers: [ac, ...cabinet], outsidePower: true })
    expect(isAcOnly(got)).toBe(false)
  })
  test('ไม่ทับข้อมูลหัวเดิม และไม่ใส่ให้จุดที่คนทั่วไปใช้ไม่ได้', () => {
    const own = station({ operator: 'PTT', ...beside(50) })
    expect(find(merge([ext(beside(50))], [own]), 'test-a')).toMatchObject({ chargers: own.chargers, caution: null })
    expect(find(merge([ext(beside(50))], [pluz('test-a', 50, { access: 'restricted' })]), 'test-a').chargers).toEqual([])
  })
  test('ปั๊มใกล้กันได้ของตัวเอง ไม่ได้ของอีกฝั่ง', () => {
    const other: ExternalStation['chargers'] = [{ type: 'DC', connector: null, kw: null, cabinetKw: 480, count: 12 }]
    const got = merge([ext(beside(50.01)), ext({ id: 'feed/b', chargers: other, ...beside(50.19) })], [pluz('in', 50), pluz('out', 50.2)])
    expect([find(got, 'in').chargers, find(got, 'out').chargers]).toEqual([cabinet, other])
    const single = merge([ext(beside(50.01))], [pluz('in', 50), pluz('out', 50.2)])
    expect(find(single, 'out').chargers).toEqual([])
  })
})

const read = (...rows: Record<string, unknown>[]) => parseExternal(JSON.stringify(rows.map((r) => ({ name: 'จุดใหม่', operator: 'เจ้าทดสอบ', source: 'https://example.com/a', ...beside(80), ...r }))), 'json')

describe('อ่านไฟล์นำเข้า', () => {
  test('CSV หลายแถวของจุดเดียวกันรวมหัวชาร์จ และได้ผลเหมือน JSON', () => {
    const csv = '\uFEFFname,lat,lng,source,type,connector,kw,count\r\n"ปั๊ม ""ก"", ขาเข้า",14.1,100.1,https://example.com,DC,CCS2,120,2\r\n"ปั๊ม ""ก"", ขาเข้า",14.1,100.1,https://example.com,AC,Type2,,\r\n'
    const json = JSON.stringify([{ name: 'ปั๊ม "ก", ขาเข้า', lat: 14.1, lng: 100.1, source: 'https://example.com', chargers: [{ type: 'DC', connector: 'CCS2', kw: 120, count: 2 }, { type: 'AC', connector: 'Type2' }] }])
    expect(parseExternal(csv, 'csv')).toEqual(parseExternal(json, 'json'))
  })
  test.each([
    ['ไม่มีที่มา', 'name,lat,lng\nก,14.1,100.1'],
    ['คอลัมน์แปลก', 'name,lat,lng,source,ราคา\nก,14.1,100.1,https://example.com,5'],
    ['ตัวเลขอ่านไม่ได้', 'name,lat,lng,source,type,kw\nก,14.1,100.1,https://example.com,DC,120 kW'],
    ['ช่องไม่ครบ', 'name,lat,lng,source\nก,14.1,100.1'],
    ['Apple Maps', 'name,lat,lng,source\nก,14.1,100.1,https://maps.apple.com/x'],
    ['PlugShare', 'name,lat,lng,source\nก,14.1,100.1,https://www.plugshare.com/x'],
  ])('ไม่รับ: %s', (_name, csv) => {
    expect(() => parseExternal(csv, 'csv')).toThrow()
  })
  test('รับลิงก์หมุด Google Maps', () => {
    const source = 'https://www.google.com/maps/search/?api=1&query=14.1,100.1'
    expect(read({ source })).toMatchObject([{ source }])
  })
})

const add = (over: Parameters<typeof station>[0], ...rows: Record<string, unknown>[]) => {
  const own = stationSets({ checked: [station({ operator: 'เจ้าทดสอบ', access: null, chargers: [], ...beside(50), ...over })] })
  const { external, result } = addExternal(own, read(...rows), now)
  return { result, map: mergeStations(own.checked, [], new Set(), [], external) }
}

describe('เพิ่มจุดภายนอก', () => {
  const sets = stationSets({ checked: [station(beside(50))], candidates: [candidate({ name: 'ตัดทิ้ง', operator: 'เจ้าทดสอบ', status: 'rejected', ...beside(70) })], external: [ext()] })
  test('ส่งซ้ำได้ผลเดิม และจุดที่ไม่ได้ส่งยังอยู่', () => {
    const first = addExternal(sets, read({}), now)
    expect([first.result.added.length, first.external.length]).toEqual([1, 2])
    const again = addExternal({ ...sets, external: first.external }, read({}), new Date())
    expect(again.result).toMatchObject({ added: [], updated: [], unchanged: first.result.added })
    expect(again.external).toEqual(first.external)
  })
  test('จุดที่มีแล้ว จุดที่ตัดทิ้ง และจุดซ้ำในชุดเดียวกัน ไม่ถูกเพิ่ม', () => {
    const { result } = addExternal(sets, read({ operator: 'ผู้ให้บริการทดสอบ', ...beside(50.1) }, beside(70.1), {}, beside(80.1), {}), now)
    expect(result.added).toHaveLength(1)
    expect(result.duplicates.map((d) => d.existing)).toEqual(['test-a', 'test-c', ...Array<string>(2).fill(result.added[0]!)])
  })
  describe('จุดเดิมไม่มีข้อมูลหัว DC', () => {
    const heads = { chargers: [{ type: 'DC', cabinetKw: 180, count: 6 }] }

    test('รับหัวให้จุดเดิม ไม่ขึ้นหมุดใหม่ และรับครั้งเดียว', () => {
      const { result, map } = add({}, { ...heads, ...beside(50.1) }, { ...heads, name: 'ซ้ำ', ...beside(50.2) })
      expect(result).toMatchObject({ lent: [{ name: 'จุดใหม่', existing: 'test-a' }], duplicates: [{ name: 'ซ้ำ', existing: 'test-a' }] })
      expect(result.added).toHaveLength(1)
      expect(map.map((s) => [s.key, s.chargers, s.outsidePower])).toEqual([['test-a', cabinet, true]])
    })
    test.each([
      ['ไม่ได้ส่งหัว DC มา', {}, {}],
      ['จุดเดิมปิดแล้ว', { status: 'closed' as const }, heads],
      ['จุดเดิมคนทั่วไปใช้ไม่ได้', { access: 'restricted' as const }, heads],
      ['จุดเดิมมีหัว DC แล้ว', { chargers: cabinet }, heads],
    ])('ไม่รับ: %s', (_name, over, row) => {
      expect(add(over, { ...row, ...beside(50.1) }).result).toMatchObject({ added: [], lent: [], duplicates: [{ existing: 'test-a' }] })
    })
  })
  test('แก้ด้วย id และบอกเมื่อไม่พบ id', () => {
    const { external, result } = addExternal(sets, read({ id: 'feed/a', ...beside(10) }, { id: 'ext/ไม่มี' }), now)
    expect(result).toMatchObject({ updated: ['feed/a'], unknown: ['ext/ไม่มี'] })
    expect(external).toHaveLength(1)
  })
  test('ดึงแหล่งเดิมใหม่ จุดที่มีคนแก้หรือเพิ่มเองยังอยู่ และไม่ซ้ำ', () => {
    const edited = ext({ source: 'https://example.com/a' })
    const own = ext({ id: 'ext/1', source: 'https://example.com/b', ...beside(20) })
    const next = replaceSource([edited, own, ext({ id: 'feed/old', ...beside(30) })], from.source, [ext(), ext({ id: 'feed/c', ...beside(20.1) }), ext({ id: 'feed/new', ...beside(40) })])
    expect(next.map((s) => s.id)).toEqual(['feed/a', 'ext/1', 'feed/new'])
    expect(next[0]?.source).toBe('https://example.com/a')
  })
})
