import { expect, test } from 'vitest'
import { BRAND_STYLES } from '../src/features/stations/ui/brand-style.ts'
import { operatorApps, services } from '../src/shared/config.ts'

test('บริการภายนอกใช้ https ทุกตัว', () => {
  for (const url of Object.values(services)) {
    if (url !== null) expect(new URL(url).protocol).toBe('https:')
  }
})

test('แอปทุกตัวตรงกับผู้ให้บริการที่รู้จักและไม่ซ้ำ', () => {
  const brands = operatorApps.map((a) => a.brand)
  expect(brands.filter((b) => !(b in BRAND_STYLES))).toEqual([])
  expect(new Set(brands).size).toBe(brands.length)
})

test('ลิงก์เปิดแอปไม่ส่งข้อมูลของผู้ใช้ไปด้วย', () => {
  for (const { open } of operatorApps) if (open !== null) expect(open).toMatch(/^[a-z][\w.+-]*:\/\/[^?#]*$/i)
})
