import { toPublic } from '../../../features/stations/domain/sets.ts'
import { respondWithSets } from '../station-sets.ts'

/** ข้อมูลเปลี่ยนเฉพาะตอนบันทึก ให้ CDN ตอบแทน DB ได้ 1 ชั่วโมง ส่วน browser ถาม CDN ทุกครั้ง */
const HEADERS = { 'Cache-Control': 'public, max-age=0, must-revalidate', 'CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' }

export const GET = () => respondWithSets(toPublic, HEADERS)
