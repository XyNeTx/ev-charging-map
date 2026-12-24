import { fetchJson } from '../../../shared/http/fetch-json.ts'
import { clubFileSchema } from '../domain/schema.ts'

/** อ่านจุดชาร์จจาก API ของเว็บเราเอง */
export const fetchClubStations = (url: URL, signal: AbortSignal) => fetchJson(url, clubFileSchema, { timeoutMs: 15_000, signal })
