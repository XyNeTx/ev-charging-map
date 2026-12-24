import { Caution } from '../shared/ui/caution.tsx'

/** onRetry: null = กำลังโหลด */
export function Opening({ onRetry }: { onRetry: (() => void) | null }) {
  return (
    <main className="scenery min-h-dvh">
      <div aria-hidden className="gantry" />
      {onRetry === null ? (
        <h1 className="p-6 text-title font-semibold">กำลังเปิด</h1>
      ) : (
        <div className="mx-auto grid max-w-[37.5rem] gap-4 p-4">
          <h1 className="text-title font-semibold">ยังเปิดไม่ได้</h1>
          <Caution alert>โหลดรายชื่อจุดชาร์จไม่ได้ เช็กอินเทอร์เน็ตแล้วลองใหม่ ถ้ายังไม่ได้ ระบบของเราอาจขัดข้อง</Caution>
          <button type="button" onClick={onRetry} className="button-main">
            ลองใหม่
          </button>
        </div>
      )}
    </main>
  )
}
