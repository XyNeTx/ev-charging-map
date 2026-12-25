import { useEffect, useRef, useState, type ReactNode } from 'react'

const FIRST = 10

type Props<T> = {
  items: readonly T[]
  keyOf: (item: T) => string
  /** ต้องเห็นเสมอแม้อยู่ในส่วนที่ซ่อน */
  always?: (item: T) => boolean
  children: (item: T) => ReactNode
}

/** รายการยาว แสดงส่วนต้นก่อน ที่เหลือกดดู */
export function MoreList<T>({ items, keyOf, always, children }: Props<T>) {
  const [all, setAll] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    // ปุ่มที่กดหายไปแล้ว focus ต้องไปต่อที่รายการแรกที่เพิ่งโผล่
    if (all) list.current?.children[FIRST]?.querySelector('button')?.focus({ preventScroll: true })
  }, [all])
  const shown = all ? items : items.filter((item, i) => i < FIRST || always?.(item))
  return (
    <>
      <ul ref={list} className="divide-y divide-line">
        {shown.map((item, i) => (
          <li key={keyOf(item)} className={all && i >= FIRST ? 'appear' : undefined}>{children(item)}</li>
        ))}
      </ul>
      {shown.length < items.length && (
        <button type="button" onClick={() => setAll(true)} className="button-soft mt-1 w-full">
          {`ดูอีก ${items.length - shown.length} จุด`}
        </button>
      )}
    </>
  )
}
