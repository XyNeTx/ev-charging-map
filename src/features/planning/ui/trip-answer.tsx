import type { FetchFailure } from '../../../shared/http/fetch-json.ts'
import type { RouteOption } from '../../routing/domain/route.ts'
import type { Answer } from '../application/plan-view.ts'
import { shownPercent } from '../domain/battery.ts'
import type { Stop } from '../domain/trip.ts'

const FAR_FROM_ROAD_KM = 1

const REASONS: Record<FetchFailure, string> = {
  aborted: 'การค้นหาถูกยกเลิก',
  timeout: 'บริการหาเส้นทางตอบช้าเกินไป',
  offline: 'ต่อบริการหาเส้นทางไม่ได้ เช็กอินเทอร์เน็ต',
  'rate-limited': 'มีคนใช้บริการหาเส้นทางมาก รอสักครู่',
  http: 'บริการหาเส้นทางขัดข้อง',
  'bad-response': 'บริการหาเส้นทางตอบข้อมูลที่อ่านไม่ได้',
}

export function LookupFailed({ failure, onRetry }: { failure: FetchFailure; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-control bg-low-tint p-4 text-low">
      <p className="font-medium">หาเส้นทางไม่ได้ตอนนี้</p>
      <p>{REASONS[failure]}</p>
      <button type="button" onClick={onRetry} className="button-soft mt-3 min-h-11 rounded-control px-5">
        ลองใหม่
      </button>
    </div>
  )
}

type NoticesProps = { routes: readonly RouteOption[]; offRoad: readonly { name: string; km: number }[] }

/** เรื่องที่ไม่ได้รวมในแผน */
export function RouteNotices({ routes, offRoad }: NoticesProps) {
  const far = offRoad.filter((p) => p.km > FAR_FROM_ROAD_KM)
  const ferry = routes.some((r) => r.ferries.length > 0)
  if (far.length === 0 && !ferry) return null
  return (
    <ul className="grid gap-1 rounded-control bg-low-tint p-4 text-low">
      {far.map(({ name, km }) => (
        <li key={name}>{`${name} ห่างถนน ${km.toFixed(1)} กม. ไม่ได้รวมในแผน`}</li>
      ))}
      {ferry && <li>เส้นทางนี้ต้องข้ามเรือ ไม่ได้คิดแบตช่วงบนเรือ</li>}
    </ul>
  )
}

export type AnswerText = { title: string; note: string; tone: '' | 'text-low' | 'text-danger' }

export function answerText(answer: Answer, end: string, reserve: number): AnswerText {
  if (answer.kind === 'ok') return { title: answer.stops === 0 ? 'ไม่ต้องแวะชาร์จ' : `แวะชาร์จ ${answer.stops} ครั้ง`, note: `ถึง${end}แล้วเหลือ ${shownPercent(answer.arrive)}%`, tone: '' }
  if (answer.kind === 'stuck') return { title: `วางแผนได้ถึง กม. ${answer.km.toFixed(0)}`, note: 'หลังจากนี้ไม่พบจุดในข้อมูลของเรา อาจมีจุดที่เรายังไม่รู้', tone: 'text-low' }
  if (answer.kind === 'empty') return { title: 'แบตไม่พอ', note: `จะหมดราว กม. ${answer.km.toFixed(0)}`, tone: 'text-danger' }
  return { title: 'แบตไม่พอ', note: `จะต่ำกว่าแบตสำรอง ${reserve}%`, tone: 'text-low' }
}

/** จุดที่ผู้ใช้ต้องไปเช็กเองก่อนออก */
export function UnverifiedNotice({ stops }: { stops: readonly Stop[] }) {
  const count = stops.filter((s) => !s.point.station.verified).length
  if (count === 0) return null
  return <p className="rounded-control bg-low-tint p-4 text-low">{`มี ${count} จุดที่ยังไม่ได้ตรวจ เช็กในแอปผู้ให้บริการก่อนออก`}</p>
}

export function Credits({ battery }: { battery: boolean }) {
  return (
    <p className="text-note text-muted">
      {battery && 'แบตเป็นค่าประมาณแบบทางราบ '}เส้นทางและจุดชาร์จบางส่วน{' '}
      <a href="https://www.openstreetmap.org/copyright" className="underline">
        © OpenStreetMap contributors
      </a>
    </p>
  )
}
