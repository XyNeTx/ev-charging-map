import { fetchJson } from '../../../shared/http/fetch-json.ts'
import { publicSetsSchema, type PublicSets } from '../domain/sets.ts'

const CACHE = 'stations'
/** เวลาที่เก็บชุดนี้ */
const KEPT_AT = 'x-kept-at'

/** ชุดล่าสุดที่เคยโหลดได้ในเครื่องนี้ null = ไม่มี หรือ browser ปิดไว้ */
async function readKept(url: URL): Promise<{ sets: PublicSets; keptAt: string | null } | null> {
  try {
    const kept = await caches.match(url, { cacheName: CACHE })
    const sets = publicSetsSchema.safeParse(await kept?.json()).data
    return sets ? { sets, keptAt: kept?.headers.get(KEPT_AT) ?? null } : null
  } catch {
    return null
  }
}

async function keep(url: URL, sets: PublicSets): Promise<void> {
  try {
    await (await caches.open(CACHE)).put(url, Response.json(sets, { headers: { [KEPT_AT]: new Date().toISOString() } }))
  } catch {
    // เก็บไม่ได้ก็ใช้งานต่อได้ แค่เปิดไม่ได้ตอน API ล่ม
  }
}

/** ชุดที่เก็บก่อนมีเวลากำกับ keptAt เป็น null */
type Loaded = { sets: PublicSets; kept: false } | { sets: PublicSets; kept: true; keptAt: string | null }

/** kept = API ล่ม จึงใช้ชุดที่เก็บไว้ในเครื่อง ไม่มีทั้งสองอย่างจะโยน error */
export async function loadStations(url: URL, signal: AbortSignal): Promise<Loaded> {
  try {
    const sets = await fetchJson(url, publicSetsSchema, { timeoutMs: 15_000, signal })
    void keep(url, sets)
    return { sets, kept: false }
  } catch (error) {
    const found = signal.aborted ? null : await readKept(url)
    if (found === null) throw error
    return { ...found, kept: true }
  }
}
