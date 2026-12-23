import { MapPin, Search } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import type { Place } from '../domain/schema.ts'
import { searchPlaces, type PlaceIndex } from '../domain/search.ts'

export type SearchElsewhere = (text: string, signal: AbortSignal) => Promise<Place[]>

type Props = {
  title: string
  loadIndex: () => Promise<PlaceIndex>
  /** เรียกบริการภายนอก 1 ครั้งต่อการกด ห้ามเรียกทุกตัวอักษร */
  searchElsewhere: SearchElsewhere
  onPick: (place: Place) => void
  /** ไม่มีแผนที่ = ไม่แสดงปุ่ม */
  onPickOnMap: (() => void) | null
  onClose: () => void
}

type Elsewhere = { text: string; status: 'loading' | 'failed' } | { text: string; status: 'done'; places: Place[] }

export function PlaceSearch({ title, loadIndex, searchElsewhere, onPick, onPickOnMap, onClose }: Props) {
  const [text, setText] = useState('')
  const [index, setIndex] = useState<PlaceIndex | null>(null)
  const [indexFailed, setIndexFailed] = useState(false)
  const [elsewhere, setElsewhere] = useState<Elsewhere | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const request = useRef<AbortController>(null)

  useEffect(() => {
    let left = false
    input.current?.focus()
    loadIndex().then(
      (loaded) => !left && setIndex(loaded),
      () => !left && setIndexFailed(true),
    )
    return () => {
      left = true
      request.current?.abort()
    }
  }, [loadIndex])

  const query = text.trim()
  const current = elsewhere?.text === query ? elsewhere : null
  const results = current?.status === 'done' ? current.places : index ? searchPlaces(index, query) : []

  async function askElsewhere() {
    request.current?.abort()
    const mine = new AbortController()
    request.current = mine
    setElsewhere({ text: query, status: 'loading' })
    try {
      const places = await searchElsewhere(query, mine.signal)
      if (!mine.signal.aborted) setElsewhere({ text: query, status: 'done', places })
    } catch {
      if (!mine.signal.aborted) setElsewhere({ text: query, status: 'failed' })
    }
  }

  /** ลูกศรเลื่อนระหว่างช่องพิมพ์ (0) กับผลแต่ละรายการ */
  function onArrow(e: KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const stops = [input.current, ...(list.current?.querySelectorAll('button') ?? [])]
    const at = stops.findIndex((el) => el === document.activeElement)
    stops[at + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
  }

  function onEnter(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    // กันไม่ให้ Enter ไปกดปุ่มที่ได้ focus ต่อ
    e.preventDefault()
    if (results[0]) onPick(results[0])
  }

  const nothing = query !== '' && results.length === 0 && (index !== null || current?.status === 'done')
  return (
    <Sheet title={title} onClose={onClose}>
      <label className="flex min-h-13 items-center gap-3 rounded-control border border-control px-4 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink">
        <Search aria-hidden size={20} className="shrink-0 text-muted" />
        <span className="sr-only">ชื่ออำเภอ จังหวัด หรือตำบล</span>
        <input
          ref={input}
          type="text"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="ชื่ออำเภอ จังหวัด หรือตำบล"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            onEnter(e)
            onArrow(e)
          }}
          className="w-full min-w-0 bg-transparent py-3 text-name outline-none placeholder:text-muted"
        />
      </label>
      {onPickOnMap && query === '' && (
        <button type="button" onClick={onPickOnMap} className="button-soft mt-3 flex min-h-13 w-full items-center justify-center gap-2 rounded-control px-4 text-name">
          <MapPin aria-hidden size={20} />
          เลือกบนแผนที่
        </button>
      )}
      <ul ref={list} aria-label="ผลการค้นหา" className="mt-3">
        {results.map((place) => (
          <li key={`${place.name} ${place.detail} ${place.at.join()}`}>
            <button type="button" onClick={() => onPick(place)} onKeyDown={onArrow} className="min-h-11 w-full rounded-control px-4 py-2.5 text-left hover:bg-ground focus-visible:bg-selected">
              <span className="block text-name">{place.name}</span>
              <span className="block text-note text-muted-strong">{place.detail}</span>
            </button>
          </li>
        ))}
      </ul>
      <output className="mt-2 block text-muted">
        {results.length > 0 && <span className="sr-only">{`พบ ${results.length} รายการ กด Enter เพื่อเลือก ${results[0]?.name ?? ''}`}</span>}
        {indexFailed && <span className="block">โหลดรายชื่อสถานที่ไม่ได้ ใช้ปุ่มค้นหาสถานที่อื่นแทนได้</span>}
        {!index && !indexFailed && query !== '' && <span className="block">กำลังโหลดรายชื่อสถานที่</span>}
        {nothing && <span className="block">{`ไม่เจอ "${query}" ${current ? 'ลองพิมพ์ชื่อเต็มหรือชื่อภาษาอังกฤษ' : 'ลองพิมพ์ชื่ออำเภอหรือจังหวัด'}`}</span>}
        {current?.status === 'failed' && <span className="block text-low">ค้นหาสถานที่อื่นไม่ได้ตอนนี้ ลองใหม่อีกครั้ง</span>}
      </output>
      {query !== '' && current?.status !== 'done' && (
        <>
          <button type="button" onClick={() => void askElsewhere()} disabled={current?.status === 'loading'} className="button-soft mt-3 min-h-13 w-full rounded-control px-4 text-name">
            {current?.status === 'loading' ? 'กำลังค้นหา' : 'ค้นหาสถานที่อื่น'}
          </button>
          <p className="mt-2 text-note text-muted">ส่งคำที่พิมพ์ไปค้นหาที่ Photon (photon.komoot.io)</p>
        </>
      )}
    </Sheet>
  )
}
