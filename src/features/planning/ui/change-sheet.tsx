import { useState } from 'react'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { describeChargers, stationName } from '../../stations/ui/labels.ts'
import { changeOptions, NO_FILTER, passes, type StationFilter } from '../application/plan-view.ts'
import type { OnRoute } from '../domain/along.ts'
import { shownPercent } from '../domain/battery.ts'
import type { Stop, Trip } from '../domain/trip.ts'
import { pointWarnings } from './point-text.ts'

type Props = { trip: Trip; stops: readonly Stop[]; index: number; onPick: (point: OnRoute) => void; onClose: () => void }

export function ChangeSheet({ trip, stops, index, onPick, onClose }: Props) {
  const [filter, setFilter] = useState<StationFilter>(NO_FILTER)
  const options = changeOptions(trip, stops, index)
  const shown = options.filter((o) => passes(o.point.station, trip.dcConnector, filter))
  const operators = [...new Set(options.flatMap((o) => (o.point.station.operator === null ? [] : [o.point.station.operator])))].toSorted((a, b) => a.localeCompare(b, 'th'))
  const current = stops[index]?.point
  const toggles = [
    { key: 'hub', label: '4 หัวขึ้นไป' },
    { key: 'fast', label: '150 kW ขึ้นไป' },
    { key: 'verified', label: 'ตรวจแล้ว' },
  ] as const
  return (
    <Sheet title="เปลี่ยนจุดแวะ" onClose={onClose}>
      <p className="text-muted">จุดที่ไปถึงได้จากจุดก่อนหน้า จุดหลังจากนี้จะจัดใหม่</p>
      <fieldset className="mt-3 flex min-w-0 flex-wrap gap-2">
        <legend className="sr-only">กรองจุดชาร์จ</legend>
        {toggles.map(({ key, label }) => (
          <label key={key} className="flex min-h-11 cursor-pointer items-center rounded-chip bg-lavender px-4 text-plum-deep has-checked:bg-plum has-checked:text-surface has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
            <input type="checkbox" checked={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.checked })} className="sr-only" />
            {label}
          </label>
        ))}
        {operators.length > 1 && (
          <select aria-label="ผู้ให้บริการ" value={filter.operator ?? ''} onChange={(e) => setFilter({ ...filter, operator: e.target.value === '' ? null : e.target.value })} className="min-h-11 min-w-0 max-w-full rounded-chip border border-control bg-surface px-4">
            <option value="">ผู้ให้บริการทั้งหมด</option>
            {operators.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        )}
      </fieldset>
      <output className="mt-4 block text-note text-muted">{shown.length === 0 ? 'ไม่มีจุดที่ตรงกับตัวกรอง' : `${shown.length} จุด`}</output>
      <ul className="mt-1 divide-y divide-line">
        {shown.map(({ point, arrive, low }) => {
          const using = point === current
          return (
            <li key={`${point.station.key} ${point.leg}`}>
              <button type="button" onClick={() => (using ? onClose() : onPick(point))} className="flex min-h-13 w-full flex-wrap items-start justify-end gap-x-3 py-3 text-left">
                <span className="min-w-0 flex-[1_1_11rem]">
                  <span className="block text-name">{stationName(point.station)}</span>
                  <span className="block text-note text-muted">{`กม. ${point.km.toFixed(0)} ${describeChargers(point.station.chargers)}`}</span>
                  {using && <span className="block text-note font-medium text-plum">แวะอยู่</span>}
                  {[...(low ? [`ถึงแล้วต่ำกว่าแบตสำรอง ${trip.reservePercent}%`] : []), ...pointWarnings(point, trip)].map((w) => (
                    <span key={w} className="block text-note text-low">
                      {w}
                    </span>
                  ))}
                </span>
                <span className={`shrink-0 text-[1.25rem] font-light ${low ? 'text-low' : ''}`}>
                  <span className="text-note">เหลือ </span>
                  {shownPercent(arrive)}%
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
