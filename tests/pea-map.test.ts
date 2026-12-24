import { describe, expect, test } from 'vitest'
import { applyPeaMap, parsePeaMap, withoutHeld, type PeaRow } from '../src/features/stations/infrastructure/pea-map.ts'
import { checkedOn } from '../src/features/stations/domain/usable.ts'
import { stationSchema } from '../src/features/stations/domain/schema.ts'
import { beside, candidate, station } from './builders.ts'

const CHECKED = '2026-02-11T00:00:00+07:00'

/** KML สมมติ */
const placemark = (name: string, hours: string | null, coordinates: string | null = '100.5,14.1,0') => `<Placemark><name>${name}</name><ExtendedData>
<Data name="ที่อยู่สถานี"><value><![CDATA[1 ม.2
จ.ทดสอบ]]></value></Data>
${hours === null ? '' : `<Data name="เวลาทำการ"><value>${hours}</value></Data>`}
</ExtendedData>${coordinates === null ? '' : `<Point><coordinates>
  ${coordinates}
</coordinates></Point>`}</Placemark>`
const kml = (...placemarks: string[]) => `<kml><Document><name>แผนที่</name><Folder><name>120 kW</name>${placemarks.join('')}</Folder></Document></kml>`

const row = (over: Partial<PeaRow> = {}): PeaRow => ({ name: 'PEA VOLTA ทดสอบ', layer: '120 kW', address: null, openHours: '24/7', ...beside(0), ...over })
const pea = (over: Parameters<typeof station>[0] = {}) => station({ id: 'pea-volta-test', ...beside(0), ...over })

describe('parsePeaMap', () => {
  test.each([
    ['00.00 น. - 24.00 น.', '24/7'],
    ['00:00-23:59', '24/7'],
    ['06.00 น. - 20.00น.', '06:00-20:00'],
    ['05.30-00.00', '05:30-24:00'],
    ['5.00 - 22.00 น.', '05:00-22:00'],
    [null, null],
  ])('เวลา %s', (text, expected) => {
    expect(parsePeaMap(kml(placemark('ก', text)))[0]?.openHours).toBe(expected)
  })

  test('อ่านชื่อ ชั้น ที่อยู่ และพิกัด ข้ามรายการที่ไม่มีพิกัด', () => {
    const rows = parsePeaMap(kml(placemark('A &amp; B', null), placemark('<![CDATA[ค & ง]]>', null), placemark('ไม่มีพิกัด', null, null)))
    expect(rows.map((r) => r.name)).toEqual(['A & B', 'ค & ง'])
    expect(rows[0]).toMatchObject({ layer: '120 kW', address: '1 ม.2 จ.ทดสอบ', lat: 14.1, lng: 100.5 })
  })
})

describe('applyPeaMap', () => {
  test('จุด PEA เดิมที่ไม่รู้เวลาได้เวลาและแหล่งใหม่ โดยวันที่ของข้อมูลเดิมไม่เปลี่ยน', () => {
    const old = pea({ sources: [{ ...station().sources[0]!, checkedAt: '2024-05-31T00:00:00+07:00' }] })
    const [s] = applyPeaMap([old], [row({ ...beside(0.1), openHours: '06:00-20:00' })], CHECKED).stations
    expect(s?.openHours).toBe('06:00-20:00')
    expect(s?.sources).toEqual([...old.sources, expect.objectContaining({ supports: ['openHours'], checkedAt: CHECKED })])
    expect(s && checkedOn(s)).toEqual(new Date('2024-05-31T00:00:00+07:00'))
  })

  test('จุดที่มีเวลาแล้ว หรือไม่ใช่ PEA ไม่เปลี่ยน', () => {
    const list = [pea({ openHours: '08:00-17:00' }), station({ id: 'other', ...beside(0) })]
    expect(applyPeaMap(list, [row()], CHECKED).stations).toEqual(list)
  })

  const short = row({ layer: '50 kW (1)', openHours: '06:00-20:00' })

  test('แถวขัดกันใช้แถวที่กำลังตรงกับตู้ของสถานี', () => {
    const old = pea({ chargers: [{ type: 'DC', connector: 'CCS2', kw: null, cabinetKw: 120, count: 1 }] })
    const { stations, conflicts } = applyPeaMap([old], [short, row({ ...beside(0.01) })], CHECKED)
    expect(stations[0]?.openHours).toBe('24/7')
    expect(conflicts).toEqual([])
  })

  test('ขัดกันและตัดสินไม่ได้ ไม่ใส่เวลาและรายงาน', () => {
    const old = pea({ chargers: [{ type: 'DC', connector: 'CCS2', kw: 25, count: 1 }] })
    expect(applyPeaMap([old], [short, row()], CHECKED)).toMatchObject({ stations: [old], conflicts: ['pea-volta-test: 06:00-20:00, 24/7'] })
  })

  test('ตู้ที่ไม่รู้กำลังไม่ตรงกับแถวที่ไม่บอกกำลัง', () => {
    const old = pea({ chargers: [{ type: 'DC', connector: 'CCS2', kw: null, count: 1 }] })
    const rows = [{ ...short, layer: 'VOLTA CONNEXT' }, row({ layer: 'DC VOLTA 25 KW' })]
    expect(applyPeaMap([old], rows, CHECKED)).toMatchObject({ stations: [old], conflicts: ['pea-volta-test: 06:00-20:00, 24/7'] })
  })

  test('แถวที่ตรงกันใช้ได้แม้กำลังไม่ตรงกับตู้', () => {
    expect(applyPeaMap([pea({ chargers: [] })], [short, { ...short, layer: '120 kW' }], CHECKED).stations[0]?.openHours).toBe('06:00-20:00')
  })

  test('จุดใหม่ที่แถวรวมกันแล้วเวลาขัดกันไม่มีเวลา', () => {
    const { stations, added, conflicts } = applyPeaMap([], [short, row()], CHECKED)
    expect(stations).toHaveLength(1)
    expect(stations[0]?.openHours).toBeNull()
    expect(stations[0]?.sources[0]?.supports).not.toContain('openHours')
    expect(conflicts).toEqual([`${added[0]}: 06:00-20:00, 24/7`])
  })

  test('จุดที่ห่างทุกจุดเกิน 300 ม. ถูกเพิ่มครั้งเดียว', () => {
    const far = row({ ...beside(5), address: 'ที่อยู่ทดสอบ' })
    const { stations, added } = applyPeaMap([pea()], [row(), far, { ...far, ...beside(5.05) }], CHECKED)
    expect(added).toHaveLength(1)
    expect(stations).toHaveLength(2)
    expect(stations[1]).toMatchObject({ id: added[0], operator: 'PEA VOLTA', access: null, openHours: '24/7', chargers: [{ type: 'DC', connector: null, kw: null, cabinetKw: 120, count: null }] })
    expect(added[0]).toMatch(/^pea-map-\d+-\d{1,4}-\d+-\d{1,4}$/)
    expect(stationSchema.parse(stations[1])).toBeTruthy()
  })

  test('ชั้นที่ไม่บอกกำลังไม่มีหัวชาร์จ', () => {
    expect(applyPeaMap([], [row({ layer: 'VOLTA CONNEXT' })], CHECKED).stations[0]?.chargers).toEqual([])
  })

  test('ห่าง 150 ถึง 300 ม. ไม่จับคู่และไม่เพิ่ม ส่วนจุดเดิมที่ไม่มีในแผนที่ยังอยู่', () => {
    const list = [pea()]
    expect(applyPeaMap(list, [row({ name: 'ใกล้ๆ', ...beside(0.2) })], CHECKED)).toEqual({ stations: list, added: [], missing: ['pea-volta-test'], unsure: ['ใกล้ๆ'], conflicts: [] })
  })
})

test('จุดที่ย้ายไป candidates แล้วไม่เพิ่มกลับมา และไม่รายงานว่าเวลาขัดกัน', () => {
  const result = { stations: [station({ id: 'a' }), station({ id: 'b' })], conflicts: ['a: 24/7, 06:00-20:00', 'b: 24/7, 06:00-20:00'] }
  const out = withoutHeld(result, [candidate({ id: 'b' })])
  expect(out.stations.map((s) => s.id)).toEqual(['a'])
  expect(out.conflicts).toEqual(['a: 24/7, 06:00-20:00'])
})
