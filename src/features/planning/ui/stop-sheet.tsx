import { Plus } from 'lucide-react'
import { useId } from 'react'
import { Caution, Diamond } from '../../../shared/ui/caution.tsx'
import { Fold } from '../../../shared/ui/fold.tsx'
import { Sheet, SheetFooter } from '../../../shared/ui/sheet.tsx'
import { canAdd } from '../../stations/domain/usable.ts'
import { dataDate, shortName } from '../../stations/ui/labels.ts'
import { PlaceCard } from '../../stations/ui/place.tsx'
import { PowerFigures, StationFacts } from '../../stations/ui/station-facts.tsx'
import { NavigateLink, StationLinks, type OperatorApp } from '../../stations/ui/station-links.tsx'
import type { OnRoute } from '../domain/along.ts'
import { detourKm, shownPercent } from '../domain/battery.ts'
import { nextIfUnavailable } from '../domain/fallback.ts'
import type { Trip } from '../domain/trip.ts'
import { fallbackText, percentText, pointWarnings, roadText, whereText } from './point-text.ts'

type Props = {
  trip: Trip
  point: OnRoute
  /** % เมื่อมาถึง null = ไปไม่ถึงจุดก่อนหน้า */
  arrive: number | null
  /** null = ยังไม่ได้แวะ */
  chargeTo: number | null
  maxDcKw: number | null
  apps: readonly OperatorApp[]
  onChargeTo: (percent: number) => void
  onAdd: () => void
  onRemove: () => void
  onClose: () => void
}

export function StopSheet({ trip, point, arrive, chargeTo, maxDcKw, apps, onChargeTo, onAdd, onRemove, onClose }: Props) {
  const sliderId = useId()
  const { station } = point
  const reachable = arrive !== null && arrive > 0
  const fallback = reachable ? fallbackText(nextIfUnavailable(trip, point, arrive), trip.reservePercent) : null
  const lowest = Math.ceil(Math.max(0, arrive ?? 0))
  const target = Math.max(lowest, chargeTo ?? 0)
  const addable = chargeTo === null && reachable && canAdd(station, trip.dcConnector)
  const warnings = pointWarnings(point, trip)
  return (
    <Sheet title={shortName(station)} tone="info" onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-note text-muted">{`${whereText(point, trip)} · ${dataDate(station)}`}</p>
        {warnings.length > 0 && (
          <Caution>
            <ul>
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </Caution>
        )}
        <dl className="flex flex-wrap gap-2.5 text-center">
          <div className="flex-[1_1_8rem] rounded-control bg-ground px-2.5 py-1.5">
            <dt className="text-note">มาถึงแบตเหลือ</dt>
            <dd className={`text-[1.875rem] leading-tight font-bold ${reachable && arrive >= trip.reservePercent ? '' : 'text-danger'}`}>{percentText(arrive)}</dd>
          </div>
          {chargeTo !== null && reachable && (
            <div className="flex-[1_1_8rem] rounded-control bg-ground px-2.5 py-1.5">
              <dt className="text-note">ชาร์จให้ถึง</dt>
              <dd className="text-[1.875rem] leading-tight font-bold">{shownPercent(Math.max(chargeTo, arrive))}%</dd>
            </div>
          )}
        </dl>
        {chargeTo !== null && reachable && (
          <div>
            <label htmlFor={sliderId} className="text-note">ลากเพื่อเปลี่ยนว่าจะชาร์จถึงเท่าไร</label>
            <input
              id={sliderId}
              type="range"
              min={lowest}
              max={100}
              value={target}
              aria-valuetext={`ชาร์จถึง ${shownPercent(target)} เปอร์เซ็นต์`}
              onChange={(e) => onChargeTo(e.target.valueAsNumber)}
              className="h-11 w-full cursor-pointer accent-sign"
            />
          </div>
        )}
        {fallback?.risky && (
          <section>
            <h3 className="font-semibold">ถ้าชาร์จที่นี่ไม่ได้</h3>
            <div className="mt-1 flex items-center gap-3 rounded-control border-[1.5px] border-danger px-3 py-2">
              <span className="text-title">
                <Diamond tone="danger">!</Diamond>
              </span>
              <div className="min-w-0 flex-1 leading-snug">
                <p className="font-semibold text-danger">{fallback.text}</p>
                <p>เผื่อไว้ก่อน ชาร์จจากจุดก่อนหน้าให้มากขึ้น หรือเปลี่ยนไปแวะจุดอื่น</p>
              </div>
            </div>
          </section>
        )}
        <PowerFigures station={station} connector={trip.dcConnector} />
        <PlaceCard station={station} />
        {addable && <NavigateLink station={station} main={false} />}
        <div>
          {fallback && !fallback.risky && (
            <Fold title="ถ้าชาร์จที่นี่ไม่ได้">
              <p>{fallback.text}</p>
            </Fold>
          )}
          <StationLinks station={station} apps={apps} />
          <StationFacts station={station} connector={trip.dcConnector} maxDcKw={maxDcKw} road={roadText(point, detourKm(point.offKm))} />
        </div>
        <p className="text-note text-muted">ข้อมูลจากการตรวจล่าสุด ไม่ใช่การยืนยันว่าหัวว่างหรือใช้งานได้ตอนนี้</p>
        {chargeTo !== null && (
          <button type="button" onClick={onRemove} className="min-h-11 font-medium text-danger underline">
            ไม่แวะที่นี่แล้ว
          </button>
        )}
        <SheetFooter>
          {addable ? (
            <button type="button" onClick={onAdd} className="button-main">
              <Plus aria-hidden size={20} strokeWidth={3} />
              แวะที่นี่ด้วย
            </button>
          ) : (
            <NavigateLink station={station} main />
          )}
        </SheetFooter>
      </div>
    </Sheet>
  )
}
