/** ต้องตรงกับ public/sw.js */
const CACHE = 'page'
const STATIC = '/_next/static/'

/** ไฟล์ของเว็บที่ HTML เรียกใช้ scripts แยกไว้เทียบว่าเป็นรุ่นเดียวกับหน้าที่เปิดอยู่ไหม */
export function filesIn(html: string): { all: string[]; scripts: string[] } {
  const all = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].flatMap(([, path]) => (path === undefined ? [] : [path.replaceAll('&amp;', '&')])))]
  return { all, scripts: all.filter((path) => /\.js(\?|$)/.test(path)) }
}

const pathOf = (url: string) => {
  const { origin, pathname, search } = new URL(url, window.location.origin)
  return origin === window.location.origin && pathname.startsWith(STATIC) ? [pathname + search] : []
}

async function store(): Promise<void> {
  await window.navigator.serviceWorker.register('/sw.js')
  await window.navigator.serviceWorker.ready
  const page = await fetch('/', { cache: 'no-store' })
  if (!page.ok) return
  const html = await page.clone().text()
  const { all, scripts } = filesIn(html)
  const open = [...document.scripts].flatMap((s) => pathOf(s.src))
  // มี deploy ใหม่หลังเปิดหน้านี้ ไฟล์ที่โหลดไว้เป็นของรุ่นเก่า เก็บปนกันแล้วจะเปิดไม่ได้
  if (scripts.length === 0 || !scripts.every((path) => open.includes(path))) return
  // ไฟล์ที่โหลดทีหลังไม่อยู่ใน HTML
  const files = [...new Set([...all, ...open, ...performance.getEntriesByType('resource').flatMap((e) => pathOf(e.name))])]
  const cache = await caches.open(CACHE)
  const before = await (await cache.match('/', { ignoreVary: true }))?.text()
  await cache.addAll(files)
  // หน้าเขียนท้ายสุด พลาดก่อนหน้านี้ชุดเดิมยังใช้ได้ครบ
  await cache.put('/', page)
  // รุ่นเดิม ไฟล์ที่รอบนี้ยังไม่ได้โหลดก็ยังใช้ได้
  if (before === html) return
  const wanted = new Set(files)
  const old = (await cache.keys()).filter(({ url }) => pathOf(url).some((path) => !wanted.has(path)))
  await Promise.all(old.map((request) => cache.delete(request)))
}

/** เก็บหน้าที่เปิดอยู่ไว้ใช้ตอนไม่มีเน็ต true = มีชุดที่เปิดได้แล้ว อาจเป็นชุดก่อนหน้า */
export async function keepPage(): Promise<boolean> {
  // ตอนพัฒนาไฟล์เปลี่ยนโดยชื่อไม่เปลี่ยน เก็บแล้วจะค้าง
  if (process.env.NODE_ENV !== 'production') return false
  try {
    // ขอไม่ให้ browser ลบเองเมื่อที่เก็บใกล้เต็ม ไม่ให้ก็ยังเก็บได้
    void window.navigator.storage.persist().catch(() => false)
    await store()
  } catch {
    // ไม่มีเน็ตหรือ browser ปิดไว้ ดูว่ามีชุดเดิมไหม
  }
  try {
    const worker = await window.navigator.serviceWorker.getRegistration()
    return Boolean(worker?.active) && (await caches.match('/', { cacheName: CACHE, ignoreVary: true })) !== undefined
  } catch {
    return false
  }
}
