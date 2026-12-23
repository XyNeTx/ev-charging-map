import { useId } from 'react'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { canUse } from '../../stations/domain/usable.ts'
import { dataDate, stationName } from '../../stations/ui/labels.ts'
import { StationFacts } from '../../stations/ui/station-facts.tsx'
import { StationLinks, type OperatorApp } from '../../stations/ui/station-links.tsx'
import type { OnRoute } from '../domain/along.ts'
import { detourKm, shownPercent } from '../domain/battery.ts'
import { nextIfUnavailable } from '../domain/fallback.ts'
import type { Trip } from '../domain/trip.ts'
import { leftText, pointWarnings, roadText } from './point-text.ts'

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
  const next = reachable ? nextIfUnavailable(trip, point, arrive) : null
  const lowest = Math.ceil(Math.max(0, arrive ?? 0))
  return (
    <Sheet title={stationName(station)} onClose={onClose}>
      <p className="text-muted">{`กม. ${point.km.toFixed(0)}${trip.turnKm === null ? '' : point.leg === 0 ? ' ขาไป' : ' ขากลับ'}`}</p>
      {pointWarnings(point, trip).length > 0 && <p className="mt-1 text-note text-low">{pointWarnings(point, trip).join(' · ')}</p>}
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
        <div>
          <dt className="text-note text-muted">มาถึงเหลือ</dt>
          <dd className={`text-[2.5rem] leading-tight font-light ${reachable ? (arrive < trip.reservePercent ? 'text-low' : '') : 'text-danger'}`}>{reachable ? `${shownPercent(arrive)}%` : 'ไปไม่ถึง'}</dd>
        </div>
        {chargeTo !== null && reachable && (
          <div>
            <dt className="text-note text-muted">ออกไปด้วย</dt>
            <dd className="text-[2.5rem] leading-tight font-light">{shownPercent(Math.max(chargeTo, arrive))}%</dd>
          </div>
        )}
      </dl>
      {chargeTo !== null && reachable && (
        <div className="mt-3">
          <label htmlFor={sliderId}>ชาร์จถึง</label>
          <input
            id={sliderId}
            type="range"
            min={lowest}
            max={100}
            value={Math.max(lowest, chargeTo)}
            aria-valuetext={`ชาร์จถึง ${shownPercent(Math.max(lowest, chargeTo))} เปอร์เซ็นต์`}
            onChange={(e) => onChargeTo(e.target.valueAsNumber)}
            className="h-11 w-full cursor-pointer accent-plum"
          />
        </div>
      )}
      {chargeTo !== null ? (
        <button type="button" onClick={onRemove} className="button-soft mt-3 min-h-13 w-full rounded-control px-4 text-name">
          เอาจุดนี้ออก
        </button>
      ) : (
        reachable &&
        canUse(station, trip.dcConnector) && (
          <button type="button" onClick={onAdd} className="button-main mt-3 min-h-13 w-full rounded-control px-4 text-name">
            แวะจุดนี้
          </button>
        )
      )}
      {reachable && (
        <div className="mt-5">
          <h3 className="text-muted">ถ้าชาร์จที่นี่ไม่ได้</h3>
          <p>{next ? `${stationName(next.point.station)} อีก ${next.driveKm.toFixed(0)} กม. ${leftText(next.arrive)}${next.point.station.verified ? '' : ' (ยังไม่ได้ตรวจ)'}` : 'ไม่พบจุดถัดไปในข้อมูลของเรา'}</p>
        </div>
      )}
      {!station.verified && <p className="mt-5 rounded-control bg-low-tint p-4 text-low">{`ข้อมูลจาก OpenStreetMap ยังไม่ได้ตรวจ เช็กในแอปผู้ให้บริการก่อนไป ${dataDate(station)}`}</p>}
      <div className="mt-5">
        <StationFacts station={station} connector={trip.dcConnector} maxDcKw={maxDcKw} road={roadText(point, detourKm(point.offKm))} />
      </div>
      <p className="mt-3 text-note text-muted">ข้อมูลจากการตรวจล่าสุด ไม่ใช่การยืนยันว่าหัวว่างหรือใช้งานได้ตอนนี้</p>
      <div className="mt-5">
        <StationLinks station={station} apps={apps} />
      </div>
    </Sheet>
  )
}
