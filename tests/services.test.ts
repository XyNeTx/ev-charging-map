import { expect, test } from 'vitest'
import { services } from '../src/config/services.ts'

test('บริการภายนอกใช้ https ทุกตัว', () => {
  for (const url of Object.values(services)) {
    if (url !== null) expect(new URL(url).protocol).toBe('https:')
  }
})
