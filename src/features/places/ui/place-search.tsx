import { Building2, BusFront, DoorOpen, Landmark, LocateFixed, MapPin, Plane, Search, Ship, ShoppingBag, Star, TrainFront, TreePalm, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Locate, Located } from '../../../shared/browser/locate.ts'
import { LocateNotice, LocatePrivacy } from '../../../shared/ui/locate-notice.tsx'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { useLocate } from '../../../shared/ui/use-locate.ts'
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
  /** null = ช่องนี้ใช้ตำแหน่งของผู้ใช้ไม่ได้ */
  gps: { locate: Locate; onLocated: (located: Located) => void } | null
  onClose: () => void
}

/** detail ขึ้นต้นด้วยประเภทของสถานที่เสมอ */
const ICONS: readonly (readonly [RegExp, LucideIcon])[] = [
  [/^(ตัวเมือง|อำเภอ|เขต |ตำบล|แขวง)/, Building2],
  [/^สถานีรถไฟ/, TrainFront],
  [/^สถานีขนส่ง/, BusFront],
  [/^สนามบิน/, Plane],
  [/^(วัด|ศาสนสถาน|โบราณสถาน|อนุสาวรีย์)/, Landmark],
  [/^(ห้างสรรพสินค้า|ตลาด)/, ShoppingBag],
  [/^ท่าเรือ/, Ship],
  [/^ด่านชายแดน/, DoorOpen],
  [/^(อุทยานแห่งชาติ|เขตอนุรักษ์|น้ำตก|หาด|น้ำพุร้อน|จุดชมวิว)/, TreePalm],
  [/^(มหาวิทยาลัย|ศูนย์ประชุม|พิพิธภัณฑ์|สวนสัตว์|สวนสนุก|สถานที่ท่องเที่ยว)/, Star],
]

function PlaceIcon({ detail }: { detail: string }) {
  const Icon = ICONS.find(([kind]) => kind.test(detail))?.[1] ?? MapPin
  return (
    <span aria-hidden className="m-0.5 grid size-11 shrink-0 place-items-center rounded-lg border-2 border-surface bg-info text-title font-bold text-surface outline-2 outline-info">
      {detail.startsWith('โรงพยาบาล') ? 'H' : <Icon size={24} />}
    </span>
  )
}

type Elsewhere = { text: string; status: 'loading' | 'failed' } | { text: string; status: 'done'; places: Place[] }

export function PlaceSearch({ title, loadIndex, searchElsewhere, onPick, onPickOnMap, gps, onClose }: Props) {
  const [text, setText] = useState('')
  const [index, setIndex] = useState<PlaceIndex | null>(null)
  const [indexFailed, setIndexFailed] = useState(false)
  const [elsewhere, setElsewhere] = useState<Elsewhere | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const request = useRef<AbortController>(null)

  useEffect(() => {
    let left = false
    input.current?.focus({ preventScroll: true })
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
    <Sheet title={title} typing onClose={onClose}>
      <label className="field flex items-center gap-3 focus-within:outline-4 focus-within:outline-ink">
        <Search aria-hidden size={24} className="shrink-0" />
        <span className="sr-only">ชื่อสถานที่ อำเภอ จังหวัด หรือตำบล</span>
        <input
          ref={input}
          type="text"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="เช่น เพชรบูรณ์ หรือ ผาซ่อนแก้ว"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            onEnter(e)
            onArrow(e)
          }}
          className="w-full min-w-0 bg-transparent py-3 outline-none placeholder:text-muted"
        />
      </label>
      {query === '' && (
        <div className="mt-3 grid gap-2">
          {gps && <MyLocation {...gps} />}
          {onPickOnMap && (
            <button type="button" onClick={onPickOnMap} className="button-soft">
              <MapPin aria-hidden size={22} />
              แตะเลือกบนแผนที่
            </button>
          )}
        </div>
      )}
      <ul ref={list} aria-label="ผลการค้นหา" className="mt-3 divide-y divide-line">
        {results.map((place) => (
          <li key={`${place.name} ${place.detail} ${place.at.join()}`}>
            <button type="button" onClick={() => onPick(place)} onKeyDown={onArrow} className="flex w-full items-center gap-3 rounded-control py-2.5 text-left hover:bg-ground">
              <PlaceIcon detail={place.detail} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{place.name}</span>
                <span className="block text-note text-muted">{place.detail}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <output className="mt-2 block text-muted">
        {results.length > 0 && <span className="sr-only">{`พบ ${results.length} รายการ กด Enter เพื่อเลือก ${results[0]?.name ?? ''}`}</span>}
        {indexFailed && <span className="block">โหลดรายชื่อสถานที่ไม่ได้ ใช้ปุ่มค้นหาเพิ่มจากอินเทอร์เน็ตแทนได้</span>}
        {!index && !indexFailed && query !== '' && <span className="block">กำลังโหลดรายชื่อสถานที่</span>}
        {nothing && <span className="block">{`ไม่เจอ "${query}" ${current ? 'ลองพิมพ์ชื่อเต็มหรือชื่อภาษาอังกฤษ' : 'ลองพิมพ์ชื่ออำเภอหรือจังหวัด'}`}</span>}
        {current?.status === 'failed' && <span className="block text-danger">ค้นหาเพิ่มไม่ได้ตอนนี้ ลองใหม่อีกครั้ง</span>}
      </output>
      {query !== '' && current?.status !== 'done' && (
        <>
          <button type="button" onClick={() => void askElsewhere()} disabled={current?.status === 'loading'} className="button-soft mt-3 w-full">
            {current?.status === 'loading' ? 'กำลังค้นหา' : 'ค้นหาเพิ่มจากอินเทอร์เน็ต'}
          </button>
          <p className="mt-2 text-note text-muted">ส่งคำที่พิมพ์ไปค้นหาที่ Photon (photon.komoot.io)</p>
        </>
      )}
    </Sheet>
  )
}

function MyLocation({ locate, onLocated }: { locate: Locate; onLocated: (located: Located) => void }) {
  const { state, start } = useLocate(locate, onLocated)
  return (
    <>
      <button type="button" onClick={start} disabled={state.status === 'busy'} className="button-soft">
        <LocateFixed aria-hidden size={22} />
        ตำแหน่งของฉัน
      </button>
      <LocatePrivacy />
      <LocateNotice state={state} onRetry={start} onPickOnMap={null} />
    </>
  )
}
