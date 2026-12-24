import { fetchJson } from '../../../shared/http/fetch-json.ts'
import { publicSetsSchema, type PublicSets } from '../domain/sets.ts'

const CACHE = 'stations'

/** ชุดล่าสุดที่เคยโหลดได้ในเครื่องนี้ null = ไม่มี หรือ browser ปิดไว้ */
async function readKept(url: URL): Promise<PublicSets | null> {
  try {
    const kept: unknown = await (await caches.match(url, { cacheName: CACHE }))?.json()
    return publicSetsSchema.safeParse(kept).data ?? null
  } catch {
    return null
  }
}

async function keep(url: URL, sets: PublicSets): Promise<void> {
  try {
    await (await caches.open(CACHE)).put(url, Response.json(sets))
  } catch {
    // เก็บไม่ได้ก็ใช้งานต่อได้ แค่เปิดไม่ได้ตอน API ล่ม
  }
}

/** kept = API ล่ม จึงใช้ชุดที่เก็บไว้ในเครื่อง ไม่มีทั้งสองอย่างจะโยน error */
export async function loadStations(url: URL, signal: AbortSignal): Promise<{ sets: PublicSets; kept: boolean }> {
  try {
    const sets = await fetchJson(url, publicSetsSchema, { timeoutMs: 15_000, signal })
    void keep(url, sets)
    return { sets, kept: false }
  } catch (error) {
    const sets = signal.aborted ? null : await readKept(url)
    if (sets === null) throw error
    return { sets, kept: true }
  }
}
