import { authorized, reply, respondWithSets } from '../../station-sets.ts'

/** ข้อมูลดิบทุกชุดรวมจุดรอตรวจ อ่านได้อย่างเดียว ใช้กับ npm run validate:live */
export async function GET(request: Request): Promise<Response> {
  return authorized(request, process.env.STATIONS_CHECK_KEY) ? respondWithSets((sets) => sets) : reply({ error: 'unauthorized' }, 401)
}
