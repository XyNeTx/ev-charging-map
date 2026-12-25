import { Check, Plug, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import type { FetchFailure } from '../../../shared/http/fetch-json.ts'
import { Caution } from '../../../shared/ui/caution.tsx'
import { connectorUnknown, needsCheck } from '../../stations/domain/usable.ts'
import { likelyNote, shortName, staleNote } from '../../stations/ui/labels.ts'
import type { RouteOption } from '../../routing/domain/route.ts'
import type { Answer } from '../application/plan-view.ts'
import { shownPercent } from '../domain/battery.ts'
import type { Stop, Trip } from '../domain/trip.ts'
import { stationNotes } from './point-text.ts'

const FAR_FROM_ROAD_KM = 1

const REASONS: Record<FetchFailure, string> = {
  aborted: 'การค้นหาถูกยกเลิก',
  timeout: 'บริการหาเส้นทางตอบช้าเกินไป',
  offline: 'ต่อบริการหาเส้นทางไม่ได้ เช็กอินเทอร์เน็ต',
  'rate-limited': 'มีคนใช้บริการหาเส้นทางมาก รอสักครู่',
  http: 'บริการหาเส้นทางขัดข้อง',
  'bad-response': 'บริการหาเส้นทางตอบข้อมูลที่อ่านไม่ได้',
}

export function LookupBusy() {
  return (
    <output className="appear barrier barrier-busy block">
      <span className="block px-4 pt-3 font-semibold">กำลังหาเส้นทาง</span>
      <span className="block px-4 pb-3 text-muted">แก้ข้อมูลด้านบนได้ระหว่างรอ</span>
    </output>
  )
}

export function LookupFailed({ failure, onRetry }: { failure: FetchFailure; onRetry: () => void }) {
  return (
    <div role="alert" className="appear barrier">
      <div className="grid gap-2 px-4 py-3">
        <p className="text-lead font-semibold">หาเส้นทางไม่ได้ตอนนี้</p>
        <p>{`${REASONS[failure]} ข้อมูลที่กรอกยังอยู่ครบ`}</p>
        <button type="button" onClick={onRetry} className="button-soft">
          ลองใหม่
        </button>
      </div>
    </div>
  )
}

type NoticesProps = { routes: readonly RouteOption[]; offRoad: readonly { name: string; km: number }[] }

/** เรื่องที่ไม่ได้รวมในแผน */
export function RouteNotices({ routes, offRoad }: NoticesProps): ReactNode {
  const notices = [
    ...offRoad.filter((p) => p.km > FAR_FROM_ROAD_KM).map(({ name, km }) => `${name} ห่างถนน ${km.toFixed(1)} กม. ไม่ได้รวมในแผน`),
    ...(routes.some((r) => r.ferries.length > 0) ? ['เส้นทางนี้ต้องข้ามเรือ ไม่ได้คิดแบตช่วงบนเรือ'] : []),
  ]
  return notices.map((notice) => <Caution key={notice}>{notice}</Caution>)
}

const SIGNS = {
  /** ไปถึงได้เลย */
  ok: { board: '', mark: 'bg-surface text-sign', Icon: Check },
  /** ต้องแวะชาร์จ */
  charge: { board: 'sign-caution', mark: 'bg-ink text-caution', Icon: Plug },
  danger: { board: '[--board:var(--color-danger)]', mark: 'bg-surface text-danger', Icon: TriangleAlert },
}

export type AnswerText = {
  title: string
  /** ทำไมต้องชาร์จ */
  why: string | null
  note: string
  tone: keyof typeof SIGNS
}

export const answerBoard = (tone: AnswerText['tone']) => SIGNS[tone].board

/** ไอคอนในวงกลมหน้าคำตอบ ให้แยกได้โดยไม่ต้องดูสี */
export function AnswerMark({ tone }: Pick<AnswerText, 'tone'>) {
  const { mark, Icon } = SIGNS[tone]
  return (
    <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full ${mark}`}>
      <Icon size={18} strokeWidth={3} />
    </span>
  )
}

/** ถ้าไม่ชาร์จเลยจะเป็นยังไง */
function without({ end, emptyKm }: Extract<Answer, { kind: 'ok' }>['alone']): string {
  if (emptyKm !== null) return `ไม่ชาร์จจะไปได้แค่ราว ${emptyKm.toFixed(0)} กม.`
  return `ไม่ชาร์จก็ถึง ${end.status === 'ok' ? '' : 'แต่'}แบตเหลือ ${shownPercent(end.arrive ?? 0)}%`
}

export function answerText(answer: Answer, end: string, reserve: number): AnswerText {
  if (answer.kind === 'ok') {
    const note = `ถึง${end}แบตเหลือ ${shownPercent(answer.arrive)}%`
    if (answer.stops === 0) return { title: 'ไปถึงได้เลย', why: null, note: `ไม่ต้องชาร์จ ${note}`, tone: 'ok' }
    const must = answer.alone.end.status !== 'ok'
    return { title: `${must ? 'ต้อง' : ''}แวะชาร์จ ${answer.stops} ครั้ง`, why: without(answer.alone), note: `แวะแล้ว${note}`, tone: 'charge' }
  }
  const bad = { tone: 'danger', why: null } as const
  if (answer.kind === 'charge-first') {
    const { first } = answer
    return { ...bad, title: 'แบตน้อยเกินไป', note: first ? `ไปชาร์จที่ ${shortName(first.point.station)} ก่อน อีก ${first.km.toFixed(1)} กม. ถึงแล้วแบตเหลือ ${shownPercent(first.arrive)}%${first.likely ? ` ${likelyNote(first.point.station)}` : ''}${stationNotes(first.point.station)}` : 'ไปไม่ถึงจุดชาร์จที่เรารู้จัก ชาร์จก่อนออกเดินทาง' }
  }
  if (answer.kind === 'charge-more') return { ...bad, title: 'ชาร์จน้อยเกินไป', note: `ชาร์จที่จุดแวะที่ ${answer.number} ให้มากขึ้น จะไปต่อได้` }
  if (answer.kind === 'stuck') return { ...bad, title: `ไปได้ถึง กม. ${answer.km.toFixed(0)}`, note: 'หลังจากนี้เราไม่พบจุดชาร์จ อาจมีจุดที่เรายังไม่รู้' }
  return { ...bad, title: 'แบตไม่พอ', note: answer.kind === 'empty' ? `แบตจะหมดราว กม. ${answer.km.toFixed(0)}` : `มีช่วงที่แบตเหลือน้อยกว่า ${reserve}%` }
}

/** จุดที่ผู้ใช้ต้องไปเช็กเองก่อนออก */
export function UnverifiedNotice({ trip, stops }: { trip: Trip; stops: readonly Stop[] }) {
  const unknown = stops.filter((s) => connectorUnknown(s.point.station, trip.dcConnector))
  const count = stops.filter((s) => needsCheck(s.point.station, trip.dcConnector)).length
  if (count === 0) return null
  return <Caution>{`มี ${count} จุดที่ยังไม่ยืนยัน${unknown.length > 0 ? 'หรือไม่รู้ชนิดหัวชาร์จ' : ''} เช็กในแอปผู้ให้บริการก่อนออก`}</Caution>
}

/** ข้อมูลที่เก่าไม่ใช่ความเสี่ยงเฉพาะจุด จึงไม่ใช้สีเตือน */
export function StaleNotice({ stops, now }: { stops: readonly Stop[]; now: Date }) {
  const note = staleNote(
    stops.map((s) => s.point.station),
    now,
  )
  return note && <p className="rounded-control bg-surface px-3 py-2 text-note">{note}</p>
}

type ClimbNoticeProps = {
  /** no-rate = ยังไม่รู้ว่ารถคันนี้ใช้แบตขึ้นเขาเท่าไร */
  state: 'loading' | 'failed' | 'no-rate' | 'moved'
  onRetry: () => void
}

/** สิ่งที่ต้องรู้เรื่องการขึ้นเขา รวมแล้วและแผนไม่เปลี่ยน = ไม่ต้องบอก */
export function ClimbNotice({ state, onRetry }: ClimbNoticeProps) {
  if (state === 'failed') {
    return (
      <Caution>
        <div className="flex flex-wrap items-center gap-2">
          <p className="flex-[1_1_9rem]">ยังไม่รวมการขึ้นเขา ทางเป็นภูเขาให้เผื่อแบต รอ 1 นาทีแล้วลองใหม่</p>
          <button type="button" onClick={onRetry} className="button-soft">
            ลองใหม่
          </button>
        </div>
      </Caution>
    )
  }
  if (state === 'no-rate') return <Caution>ยังไม่รวมการขึ้นเขา เพราะยังไม่ได้ใส่ค่าขึ้นเขาในข้อมูลรถ</Caution>
  return <output className="appear block rounded-control bg-surface px-3 py-2">{state === 'loading' ? 'กำลังรวมการขึ้นเขา' : 'รวมการขึ้นเขาแล้ว จุดแวะจึงต่างจากแผนทางราบ'}</output>
}

/** climbM = ไต่รวมทั้งทริป null = คิดบนทางราบ */
export function Credits({ battery, climbM }: { battery: boolean; climbM: number | null }) {
  return (
    <p className="text-note text-muted">
      {battery && (climbM === null ? 'แบตเป็นค่าประมาณบนทางราบ ' : `แบตเป็นค่าประมาณ รวมทางขึ้นเขา ${Math.round(climbM).toLocaleString('th-TH')} ม. แล้ว `)}เส้นทางและจุดชาร์จบางส่วน{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
        © OpenStreetMap contributors
      </a>
      {climbM !== null && (
        <>
          {' '}
          ความสูง{' '}
          <a href="https://open-meteo.com/en/docs/elevation-api" target="_blank" rel="noreferrer" className="underline">
            Open-Meteo
          </a>
        </>
      )}
    </p>
  )
}
