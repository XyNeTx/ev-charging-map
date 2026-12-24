const ENDPOINT = 'https://overpass-api.de/api/interpreter'

/** เรียก Overpass จากสคริปต์ที่รันเองเท่านั้น ไม่ใช้ในเว็บ test หรือ CI selectors ใช้ area.th แทนประเทศไทย */
export async function fetchOverpass(selectors: string, out: string, retries = 1): Promise<unknown> {
  const query = `[out:json][timeout:180];\narea["ISO3166-1"="TH"][admin_level=2]->.th;\n(${selectors});\nout ${out};`
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'User-Agent': 'ev-charging-map/0.1' },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(190_000),
    })
    if (!res.ok) throw new Error(`Overpass ตอบ HTTP ${res.status}`)
    return await res.json()
  } catch (error) {
    if (retries === 0) throw new Error(`เรียก Overpass ไม่ได้ ลอง export จาก overpass-turbo.eu แล้วใช้ --osm-raw แทน\n\n${query}\n`, { cause: error })
    await new Promise((done) => setTimeout(done, 10_000))
    return fetchOverpass(selectors, out, retries - 1)
  }
}
