import { useState } from 'react'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { staleNote } from '../../stations/ui/labels.ts'
import { changeOptions, NO_FILTER, passes, type ChangeOption, type StationFilter } from '../application/plan-view.ts'
import type { OnRoute } from '../domain/along.ts'
import type { Stop, Trip } from '../domain/trip.ts'
import { ArriveNumber, PointSummary } from './point-summary.tsx'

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
  const toggles = [
    { key: 'hub', label: '4 หัวขึ้นไป' },
    { key: 'fast', label: '150 kW ขึ้นไป' },
    { key: 'verified', label: 'ยืนยันแล้ว' },
  ] as const
  const list = (title: string, note: string, rows: readonly ChangeOption[]) =>
    rows.length > 0 && (
      <section className="mt-5">
        <h3 className="text-lead font-semibold">{title}</h3>
        <p className="text-note text-muted">{note}</p>
        <ul className="divide-y divide-line">
          {rows.map(({ point, arrive }) => (
            <li key={`${point.station.key} ${point.leg}`}>
              <button type="button" onClick={() => (point === current ? onClose() : onPick(point))} className="flex w-full flex-wrap items-center justify-end gap-x-3 py-3 text-left">
                <span className="min-w-0 flex-[1_1_11rem]">
                  <PointSummary trip={trip} point={point}>
                    {point === current && <span className="block text-note font-semibold text-sign">แวะอยู่</span>}
                  </PointSummary>
                </span>
                <ArriveNumber trip={trip} arrive={arrive} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    )
  return (
    <Sheet title={`เปลี่ยนจุดแวะที่ ${index + 1}`} onClose={onClose}>
      <p>เลือกจุดใหม่ แล้วเราจะจัดจุดหลังจากนั้นให้เอง</p>
      <fieldset className="mt-3 flex min-w-0 flex-wrap gap-2">
        <legend className="sr-only">กรองจุดชาร์จ</legend>
        {toggles.map(({ key, label }) => (
          <label key={key} className="button-soft cursor-pointer has-checked:bg-caution has-focus-visible:outline-4 has-focus-visible:outline-offset-3">
            <input type="checkbox" checked={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.checked })} className="sr-only" />
            {label}
          </label>
        ))}
        {operators.length > 1 && (
          <select aria-label="ผู้ให้บริการ" value={filter.operator ?? ''} onChange={(e) => setFilter({ ...filter, operator: e.target.value === '' ? null : e.target.value })} className="button-soft max-w-full min-w-0">
            <option value="">ผู้ให้บริการทั้งหมด</option>
            {operators.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        )}
      </fieldset>
      <output className="mt-4 block text-note text-muted">{shown.length === 0 ? 'ไม่มีจุดที่ตรงกับตัวกรอง ลองเอาตัวกรองออก' : `${shown.length} จุด`}</output>
      {stale && <p className="text-note text-muted">{stale}</p>}
      {list(
        'ไปถึงสบายๆ',
        'เรียงจากไกลสุดก่อน',
        shown.filter((o) => !o.low),
      )}
      {list(
        'ไปถึงได้ แต่แบตเหลือน้อย',
        `ถึงแล้วเหลือน้อยกว่า ${trip.reservePercent}%`,
        shown.filter((o) => o.low),
      )}
    </Sheet>
  )
}
