import boundary from '../../../../../data/thailand-boundary.json'
import { importExternal, SaveRefused } from '../../../../features/stations/application/save-sets.ts'
import type { ExternalInput } from '../../../../features/stations/domain/external.ts'
import { parseExternal } from '../../../../features/stations/infrastructure/external-file.ts'
import { boundarySchema } from '../../../../shared/geo/boundary.ts'
import { authorized, openStore, reply, unavailable } from '../../station-sets.ts'

const MAX_STATIONS = 500

/** เพิ่มหรือแก้จุดภายนอก รับ JSON หรือ CSV วิธีใช้อยู่ใน docs/ev-station-external.md */
export async function POST(request: Request): Promise<Response> {
  if (!authorized(request, process.env.STATIONS_WRITE_KEY)) return reply({ error: 'unauthorized' }, 401)
  let inputs: ExternalInput[]
  try {
    inputs = parseExternal(await request.text(), request.headers.get('content-type')?.startsWith('text/csv') ? 'csv' : 'json')
  } catch (error) {
    return reply({ error: 'invalid', message: error instanceof Error ? error.message : 'อ่านข้อมูลไม่ได้' }, 422)
  }
  if (inputs.length > MAX_STATIONS) return reply({ error: 'too_many', message: `ส่งได้ครั้งละไม่เกิน ${MAX_STATIONS} จุด` }, 413)
  const dryRun = new URL(request.url).searchParams.get('dryRun') === '1'
  try {
    return reply({ dryRun, ...(await importExternal(openStore(), inputs, boundarySchema.parse(boundary).rings, new Date(), dryRun)) }, 200)
  } catch (error) {
    if (error instanceof SaveRefused) return reply({ error: error.reason, message: error.message }, error.reason === 'conflict' ? 409 : 422)
    return unavailable(error)
  }
}
