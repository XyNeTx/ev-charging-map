import { ChevronLeft, Info, List, LocateFixed } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Caution } from '../../../shared/ui/caution.tsx'
import { LocateNotice, LocatePrivacy } from '../../../shared/ui/locate-notice.tsx'
import type { LocateState } from '../../../shared/ui/use-locate.ts'
import type { Place } from '../../places/domain/schema.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { shortName, staleNote, stationWarnings, usableHeads } from '../../stations/ui/labels.ts'
import type { CarSettings } from '../application/car-settings.ts'
import { nearestStations, type FindNear, type Near, type Reach } from '../application/near.ts'
import { arrivePercent } from '../domain/battery.ts'
import { driveText } from './point-text.ts'
import { ArriveNumber } from './point-summary.tsx'
import { StartPercentSlider } from './trip-fields.tsx'
import { useNear } from './use-near.ts'

type Props = {
  /** map = แถบใต้แผนที่ (จอเล็ก), list = รายการเต็มหน้า (จอเล็ก), both = จอกว้าง เห็นแผนที่ข้างๆ */
  mode: 'map' | 'list' | 'both'
  /** null = ยังไม่รู้ว่าอยู่ที่ไหน */
  here: Place | null
  locating: LocateState
  car: CarSettings | null
  startPercent: number
  now: Date
  stations: readonly MapStation[]
  /** null = ยังไม่รู้ตำแหน่งหรือยังไม่เลือกรถ */
  reach: Reach | null
  findNear: FindNear
  /** แจ้งเมื่อแผนที่เปิดไม่ได้ */
  notice: ReactNode
  onPercent: (percent: number) => void
  onLocate: () => void
  onPickOnMap: (() => void) | null
  onChooseCar: () => void
  onList: () => void
  /** null = ไม่มีแผนที่ให้กลับไป */
  onMap: (() => void) | null
  onOpen: (near: Near) => void
  onAbout: () => void
}

/** หน้าแรก: จุดชาร์จรอบตัวและแบตไปได้ถึงไหน */
export function NearPage({ mode, here, locating, car, startPercent, now, stations, reach, findNear, notice, onPercent, onLocate, onPickOnMap, onChooseCar, onList, onMap, onOpen, onAbout }: Props) {
  const count = reach ? (
    <p className="min-w-0 flex-[1_1_10rem] leading-snug">
      <strong className="text-title font-bold">{`${reach.stations.toLocaleString('th-TH')} จุด`}</strong> ที่ไปถึงได้
      <span className="block text-note text-muted">{reach.km > 0 ? `ไปได้ราว ${reach.km.toFixed(0)} กม. ใช้กับรถคุณได้แน่ ${reach.usable} จุด` : 'แบตเหลือไม่เกินที่อยากเผื่อไว้แล้ว ไปจุดที่ใกล้สุดก่อน'}</span>
    </p>
  ) : (
    <p className="min-w-0 flex-[1_1_10rem] leading-snug">
      <strong className="text-title font-bold">{`${stations.length.toLocaleString('th-TH')} จุด`}</strong> ที่เรารู้จัก
      <span className="block text-note text-muted">แตะตัวเลขเพื่อซูม แตะหมุดเพื่อดูรายละเอียด</span>
    </p>
  )
  return (
    <main className={`bg-surface ${mode === 'map' ? 'border-t-3 border-ink' : 'min-h-full'}`}>
      {mode === 'map' ? (
        <h1 className="sr-only">จุดชาร์จใกล้ฉัน</h1>
      ) : (
        <div className="flex items-center gap-3 bg-sign px-4 py-3 text-surface [--focus:var(--color-surface)]">
          {mode === 'list' && onMap && (
            <button type="button" onClick={onMap} aria-label="กลับไปแผนที่" className="button-round">
              <ChevronLeft aria-hidden size={26} />
            </button>
          )}
          <h1 className="text-title font-semibold">จุดชาร์จใกล้ฉัน</h1>
        </div>
      )}
      <div className={`mx-auto grid max-w-[37.5rem] gap-3 px-4 ${mode === 'map' ? 'py-3' : 'pt-4 pb-7'}`}>
        {notice}
        {car ? (
          <StartPercentSlider value={startPercent} reserve={car.reservePercent} onChange={onPercent} />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-[1_1_10rem]">เลือกรถก่อน เราจึงรู้ว่าแบตไปได้ถึงไหน และหัวไหนใช้ได้</p>
            <button type="button" onClick={onChooseCar} className="button-soft">
              เลือกรถ
            </button>
          </div>
        )}
        <LocateNotice state={locating} onRetry={onLocate} onPickOnMap={onPickOnMap} />
        <div className="flex flex-wrap items-center gap-3">
          {count}
          {here && mode === 'map' && (
            <button type="button" onClick={onList} className="button-soft bg-caution!">
              <List aria-hidden size={22} />
              ดูรายการ
            </button>
          )}
          {here && mode !== 'map' && (
            <button type="button" onClick={onLocate} className="button-soft">
              <LocateFixed aria-hidden size={22} />
              หาตำแหน่งใหม่
            </button>
          )}
        </div>
        {!here && locating.status === 'idle' && (
          <>
            <button type="button" onClick={onLocate} className="button-main mb-1.5">
              <LocateFixed aria-hidden size={24} />
              หาจุดชาร์จใกล้ฉัน
            </button>
            <LocatePrivacy />
          </>
        )}
        {mode !== 'map' && (
          <>
            {here && <NearestList here={here} car={car} startPercent={startPercent} now={now} stations={stations} findNear={findNear} onOpen={onOpen} />}
            {here && <LocatePrivacy />}
            <button type="button" onClick={onAbout} className="flex min-h-11 items-center gap-2 self-start text-left text-info underline">
              <Info aria-hidden size={20} className="shrink-0" />
              เว็บนี้ทำงานยังไง และข้อมูลมาจากไหน
            </button>
          </>
        )}
      </div>
    </main>
  )
}

type ListProps = Pick<Props, 'car' | 'startPercent' | 'now' | 'stations' | 'findNear' | 'onOpen'> & { here: Place }

function NearestList({ here, car, startPercent, now, stations, findNear, onOpen }: ListProps) {
  const { at } = here
  const candidates = useMemo(() => nearestStations(stations, at), [stations, at])
  const near = useNear(findNear, at, candidates)
  const stale = staleNote(candidates, now)
  const connector = car?.dcConnector ?? null
  return (
    <section>
      <output className="block text-note text-muted">{near === null ? 'กำลังหาระยะขับ' : near.list.length === 0 ? 'ไม่มีจุดที่ตรงกับตัวกรอง ลองเอาตัวกรองออก' : `${near.list.length} จุดที่ใกล้สุดจาก${here.name} ${here.detail} แบตคิดบนทางราบ แตะเพื่อคิดรวมทางขึ้นเขา เวลาไม่รวมรถติด`}</output>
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
                <span className="block font-semibold">{driveText(n, n.minutes === null)}</span>
                <span className="block text-note text-muted">{[n.station.operator, car && usableHeads(n.station, connector)].filter((x) => x !== null).join(' ')}</span>
                {stationWarnings(n.station, connector).map((w) => (
                  <span key={w} className="block text-note text-unsure">
                    {w}
                  </span>
                ))}
              </span>
              {car && <ArriveNumber trip={car} arrive={arrivePercent({ start: startPercent, km: n.km }, car.kmPerPercent)} />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
