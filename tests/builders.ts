import type { Candidate, Station } from '../src/data/schema.ts'

/** ข้อมูลสมมติสำหรับ test เท่านั้น ห้ามนำไปใส่ data/ */
export function station(over: Partial<Station> = {}): Station {
  return {
    id: 'test-a',
    osmId: null,
    name: 'สถานีทดสอบ',
    operator: 'ผู้ให้บริการทดสอบ',
    placeName: null,
    placeType: 'gas',
    lat: 14.8,
    lng: 100.65,
    coordPrecision: 'exact',
    access: 'public',
    chargers: [{ type: 'DC', connector: 'CCS2', kw: 120, count: 2 }],
    openHours: null,
    parkingNote: null,
    note: null,
    status: 'active',
    sources: [{ url: 'https://example.com/a', publisher: 'ทดสอบ', license: 'ทดสอบ', supports: ['coordinates', 'chargers', 'status'], checkedAt: '2026-12-01T09:00:00+07:00' }],
    ownerVerifiedAt: null,
    ...over,
  }
}

export function candidate(over: Partial<Candidate> = {}): Candidate {
  return { id: 'test-c', osmId: null, name: 'จุดรอตรวจ', operator: null, lat: 16.42, lng: 101.16, reason: 'ทดสอบ', sources: [], foundAt: '2026-12-01T09:00:00+07:00', status: 'pending', ...over }
}
