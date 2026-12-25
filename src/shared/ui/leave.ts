/**
 * เล่นตอนปิด เรียกใน cleanup ของ useLayoutEffect
 * React ถอด element ทันที จึงเอา element เดิมกลับมาเล่นนอก React แล้วลบทิ้ง ของข้างหลังกดได้ตลอด
 */
export function leave(element: HTMLElement, keyframes: Keyframe[], durationMs: number) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const content = element.lastElementChild
  const scrolled = content?.scrollTop ?? 0
  queueMicrotask(() => {
    // effect แค่เริ่มใหม่ ไม่ได้ถูกถอด
    if (element.isConnected) return
    element.inert = true
    element.style.animation = 'none'
    element.style.pointerEvents = 'none'
    document.body.append(element)
    // ถอดแล้วตำแหน่งที่เลื่อนไว้หาย
    if (content) content.scrollTop = scrolled
    element.animate(keyframes, { duration: durationMs, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' }).onfinish = () => element.remove()
  })
}
