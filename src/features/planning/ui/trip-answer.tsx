import type { FetchFailure } from '../../../shared/http/fetch-json.ts'
import type { RouteOption } from '../../routing/domain/route.ts'
import type { TripPlan } from '../application/plan-trip.ts'
import { shownPercent } from '../domain/battery.ts'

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

function answer({ plan, evaluation, trip }: TripPlan): { title: string; note: string; low: boolean } {
  if (!plan.complete) return { title: `วางแผนได้ถึง กม. ${plan.reachKm.toFixed(0)}`, note: 'หลังจากนี้ไม่พบจุดในข้อมูลของเรา อาจมีจุดที่เรายังไม่รู้', low: true }
  const left = `เหลือ ${shownPercent(evaluation.end.arrive ?? 0)}%`
  if (plan.stops.length === 0) return { title: 'ถึงได้โดยไม่ต้องชาร์จ', note: left, low: false }
  return { title: `ต้องแวะชาร์จ ${plan.stops.length} ครั้ง`, note: `ถ้าชาร์จตามแผน ถึงแล้ว${left} ไม่ต่ำกว่าแบตสำรอง ${trip.reservePercent}%`, low: false }
}

export function TripAnswer({ km, tripPlan }: { km: number; tripPlan: TripPlan | null }) {
  const result = tripPlan && answer(tripPlan)
  const unverified = tripPlan?.plan.stops.filter((s) => !s.point.station.verified).length ?? 0
  return (
    <div className="grid gap-3">
      <output className="block">
        <span className="block text-muted">{km.toFixed(0)} กม.</span>
        {result && (
          <>
            <span className={`block text-title font-light ${result.low ? 'text-low' : ''}`}>{result.title}</span>
            <span className="block">{result.note}</span>
          </>
        )}
      </output>
      {unverified > 0 && <p className="rounded-control bg-low-tint p-4 text-low">{`มี ${unverified} จุดที่ยังไม่ได้ตรวจ เช็กในแอปผู้ให้บริการก่อนออก`}</p>}
      <p className="text-note text-muted">
        {tripPlan && 'แบตเป็นค่าประมาณแบบทางราบ '}เส้นทางและจุดชาร์จบางส่วน{' '}
        <a href="https://www.openstreetmap.org/copyright" className="underline">
          © OpenStreetMap contributors
        </a>
      </p>
    </div>
  )
}
