import { LocateFixed } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Caution } from '../../../shared/ui/caution.tsx'
import { LocateNotice, LocatePrivacy } from '../../../shared/ui/locate-notice.tsx'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import type { LocateState } from '../../../shared/ui/use-locate.ts'
import type { Place } from '../../places/domain/schema.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { shortName, staleNote, stationWarnings, usableHeads } from '../../stations/ui/labels.ts'
import type { CarSettings } from '../application/car-settings.ts'
import { nearestStations, operatorsNear, type FindNear, type Near } from '../application/near.ts'
import { NO_FILTER, type StationFilter } from '../application/plan-view.ts'
import { arrivePercent } from '../domain/battery.ts'
import { driveText } from './point-text.ts'
import { ArriveNumber } from './point-summary.tsx'
import { FilterToggle, StationFilters } from './station-filters.tsx'
import { useNear } from './use-near.ts'

type Props = {
  /** null = ยังหาตำแหน่งไม่ได้ */
  here: Place | null
  locating: LocateState
  car: CarSettings | null
  startPercent: number
  now: Date
  stations: readonly MapStation[]
  findNear: FindNear
  onLocate: () => void
  onPickOnMap: (() => void) | null
  onChooseCar: () => void
  onOpen: (near: Near) => void
  onClose: () => void
}

export function NearSheet({ here, locating, car, startPercent, now, stations, findNear, onLocate, onPickOnMap, onChooseCar, onOpen, onClose }: Props) {
  const [filter, setFilter] = useState<StationFilter>(NO_FILTER)
  const [withUnknown, setWithUnknown] = useState(false)
  const at = here?.at ?? null
  const connector = car?.dcConnector ?? null
  const candidates = useMemo(() => (at ? nearestStations(stations, at, connector, filter, withUnknown) : []), [stations, at, connector, filter, withUnknown])
  const operators = useMemo(() => (at ? operatorsNear(stations, at, connector, withUnknown) : []), [stations, at, connector, withUnknown])
  const near = useNear(findNear, at, candidates)
  const stale = staleNote(candidates, now)
  return (
    <Sheet title="จุดชาร์จใกล้ฉัน" onClose={onClose}>
      <div className="grid gap-3">
        {here && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="flex-[1_1_10rem]">
              <span className="block font-medium">{`จาก${here.name}`}</span>
              <span className="block text-note text-muted">{here.detail}</span>
            </p>
            <button type="button" onClick={onLocate} className="button-soft">
              <LocateFixed aria-hidden size={22} />
              {here.accuracyM === undefined ? 'ใช้ตำแหน่งของฉัน' : 'หาใหม่'}
            </button>
          </div>
        )}
        <LocateNotice state={locating} onRetry={onLocate} onPickOnMap={onPickOnMap} />
        <LocatePrivacy />
        {!car && (
          <Caution>
            <p>เลือกรถก่อน เราจึงรู้ว่าหัวไหนใช้ได้และแบตจะเหลือเท่าไร</p>
            <button type="button" onClick={onChooseCar} className="button-soft mt-2">
              เลือกรถ
            </button>
          </Caution>
        )}
      </div>
      {here && car && (
        <>
          <StationFilters filter={filter} operators={operators} disabled={near === null} onChange={setFilter}>
            <FilterToggle label="รวมที่ไม่รู้ชนิดหัว" checked={withUnknown} onChange={setWithUnknown} />
          </StationFilters>
          <output className="mt-4 block text-note text-muted">{near === null ? 'กำลังหาระยะขับ' : near.list.length === 0 ? 'ไม่มีจุดที่ตรงกับตัวกรอง ลองเอาตัวกรองออก' : `${near.list.length} จุดที่ใกล้สุด คิดจากแบต ${startPercent}% บนทางราบ แตะเพื่อคิดรวมทางขึ้นเขา เวลาไม่รวมรถติด`}</output>
          {near && stale && <p className="text-note text-muted">{stale}</p>}
          {near?.estimated && (
            <div className="mt-2">
              <Caution>หาระยะตามถนนไม่ได้ตอนนี้ ระยะเป็นค่าประมาณจากเส้นตรง</Caution>
            </div>
          )}
          <ul className="divide-y divide-line">
            {near?.list.map((n) => (
              <li key={n.station.key}>
                <button type="button" onClick={() => onOpen(n)} className="flex w-full flex-wrap items-center justify-end gap-x-3 py-3 text-left">
                  <span className="min-w-0 flex-[1_1_11rem]">
                    <span className="block leading-snug font-medium">{shortName(n.station)}</span>
                    <span className="block font-semibold">{driveText(n)}</span>
                    <span className="block text-note text-muted">{[n.station.operator, usableHeads(n.station, connector)].filter((x) => x !== null).join(' ')}</span>
                    {stationWarnings(n.station, connector).map((w) => (
                      <span key={w} className="block text-note text-unsure">
                        {w}
                      </span>
                    ))}
                  </span>
                  <ArriveNumber trip={car} arrive={arrivePercent({ start: startPercent, km: n.km }, car.kmPerPercent)} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  )
}
