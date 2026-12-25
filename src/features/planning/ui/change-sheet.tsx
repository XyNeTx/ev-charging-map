import { useState } from 'react'
import { Fold } from '../../../shared/ui/fold.tsx'
import { MoreList } from '../../../shared/ui/more-list.tsx'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { staleNote } from '../../stations/ui/labels.ts'
import { changeOptions, NO_FILTER, passes, type ChangeOption, type StationFilter } from '../application/plan-view.ts'
import type { OnRoute } from '../domain/along.ts'
import type { Stop, Trip } from '../domain/trip.ts'
import { ArriveNumber, PointSummary } from './point-summary.tsx'
import { StationFilters } from './station-filters.tsx'

type Props = { trip: Trip; stops: readonly Stop[]; index: number; onPick: (point: OnRoute) => void; onClose: () => void }

export function ChangeSheet({ trip, stops, index, onPick, onClose }: Props) {
  const [filter, setFilter] = useState<StationFilter>(NO_FILTER)
  const options = changeOptions(trip, stops, index)
  const shown = options.filter((o) => passes(o.point.station, trip.dcConnector, filter))
  const operators = [...new Set(options.flatMap((o) => (o.point.station.operator === null ? [] : [o.point.station.operator])))].toSorted((a, b) => a.localeCompare(b, 'th'))
  const current = stops[index]?.point
  const stale = staleNote(
    options.map((o) => o.point.station),
    trip.now,
  )
  const easy = shown.filter((o) => !o.low)
  const low = shown.filter((o) => o.low)
  const list = (rows: readonly ChangeOption[]) => (
    <MoreList items={rows} keyOf={({ point }) => `${point.station.key} ${point.leg}`} always={({ point }) => point === current}>
      {({ point, arrive }) => (
        <button type="button" onClick={() => (point === current ? onClose() : onPick(point))} className="flex w-full flex-wrap items-center justify-end gap-x-3 rounded-control py-2.5 text-left hover:bg-ground">
          <span className="min-w-0 flex-[1_1_11rem]">
            <PointSummary trip={trip} point={point}>
              {point === current && <span className="block text-note font-semibold text-sign">แวะอยู่</span>}
            </PointSummary>
          </span>
          <ArriveNumber trip={trip} arrive={arrive} />
        </button>
      )}
    </MoreList>
  )
  return (
    <Sheet title={`เปลี่ยนจุดแวะที่ ${index + 1}`} onClose={onClose}>
      <p>เลือกจุดใหม่ แล้วเราจะจัดจุดหลังจากนั้นให้เอง</p>
      <StationFilters filter={filter} operators={operators} onChange={setFilter} />
      <output className="mt-1 block text-note text-muted">{shown.length === 0 ? 'ไม่มีจุดที่ตรงกับตัวกรอง ลองเอาตัวกรองออก' : `${shown.length} จุด`}</output>
      {stale && <p className="text-note text-muted">{stale}</p>}
      {easy.length > 0 && (
        <section className="mt-3 mb-4">
          <h3 className="text-lead font-semibold">
            ไปถึงสบายๆ <span className="text-note font-normal text-muted">ไกลสุดก่อน</span>
          </h3>
          {list(easy)}
        </section>
      )}
      {low.length > 0 && (
        <Fold key={String(easy.length === 0)} title={`ถึงแล้วแบตเหลือน้อยกว่า ${trip.reservePercent}% ${low.length} จุด`} open={easy.length === 0 || low.some((o) => o.point === current)}>
          {list(low)}
        </Fold>
      )}
    </Sheet>
  )
}
