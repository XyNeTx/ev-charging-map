// เปิดหน้าเว็บจากที่เก็บไว้ตอนไม่มีเน็ต ไฟล์นี้อ่านอย่างเดียว ตัวเก็บคือ src/shared/browser/keep-page.ts
// ไม่แตะแผนที่ เส้นทาง ค้นหา และ API มีแค่หน้าแรกกับไฟล์ของเว็บเอง

/**
 * tsconfig มีแค่ type ของหน้าเว็บ ไม่มีของ service worker จึงบอกเฉพาะที่ใช้
 * @typedef {{ waitUntil: (work: Promise<unknown>) => void }} LifeEvent
 * @typedef {{ request: Request, respondWith: (response: Promise<Response>) => void }} AskEvent
 * @typedef {{ skipWaiting: () => Promise<void>, clients: { claim: () => Promise<void> }, location: Location, addEventListener: ((type: 'install' | 'activate', run: (event: LifeEvent) => void) => void) & ((type: 'fetch', run: (event: AskEvent) => void) => void) }} PageWorker
 */
const worker = /** @type {PageWorker} */ (/** @type {unknown} */ (globalThis))

const CACHE = 'page'
/** เน็ตช้าเกินนี้ใช้หน้าที่เก็บไว้ */
const SLOW_MS = 5000

/** @param {Request | string} request */
const kept = (request) => caches.match(request, { cacheName: CACHE, ignoreVary: true })

/**
 * เน็ตก่อนเสมอ จึงได้รุ่นล่าสุดหลัง deploy
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function page(request) {
  const saved = await kept('/')
  if (!saved) return fetch(request)
  /** @type {Promise<Response>} */
  const slow = new Promise((resolve) => {
    setTimeout(() => resolve(saved), SLOW_MS)
  })
  return Promise.race([fetch(request).catch(() => saved), slow])
}

/**
 * ชื่อไฟล์เปลี่ยนตามเนื้อหา ของที่เก็บไว้จึงไม่มีวันเก่า
 * @param {Request} request
 * @returns {Promise<Response>}
 */
const file = async (request) => (await kept(request)) ?? fetch(request)

worker.addEventListener('install', (event) => event.waitUntil(worker.skipWaiting()))
worker.addEventListener('activate', (event) => event.waitUntil(worker.clients.claim()))
worker.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== worker.location.origin) return
  if (request.mode === 'navigate' && url.pathname === '/') event.respondWith(page(request))
  else if (url.pathname.startsWith('/_next/static/')) event.respondWith(file(request))
})
