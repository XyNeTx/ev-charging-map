import { ChevronLeft, Info, List, LocateFixed } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Caution } from '../../../shared/ui/caution.tsx'
import { Fold } from '../../../shared/ui/fold.tsx'
import { LocateNotice, LocatePrivacy } from '../../../shared/ui/locate-notice.tsx'
import { useDrag } from '../../../shared/ui/use-drag.ts'
import type { LocateState } from '../../../shared/ui/use-locate.ts'
import type { Place } from '../../places/domain/schema.ts'
import type { MapStation } from '../../stations/domain/merge.ts'
import { shortName, shortWarning, staleNote, stationWarnings } from '../../stations/ui/labels.ts'
import { PlaceLine } from '../../stations/ui/place.tsx'
import { PowerLine } from '../../stations/ui/station-facts.tsx'
import type { CarSettings } from '../application/car-settings.ts'
import { nearestStations, type FindNear, type Near, type Reach } from '../application/near.ts'
import { arrivePercent } from '../domain/battery.ts'
import { driveText } from './point-text.ts'
import { ArriveNumber } from './point-summary.tsx'
import { CHIP_ROW } from './station-filters.tsx'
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
  /** ชิปตัวกรอง จอเล็กลอยอยู่บนแผนที่แทน */
  chips: ReactNode
  /** แสดงเฉพาะจุดที่ไปถึงแล้วแบตไม่ต่ำกว่าที่เผื่อไว้ */
  onlyReachable: boolean
  /** null = ยังไม่รู้ตำแหน่งหรือยังไม่เลือกรถ */
  reach: Reach | null
  findNear: FindNear
  /** กรองอยู่ จำนวนจุดจึงไม่ใช่ทั้งหมด */
  filtered: boolean
  /** แจ้งเมื่อแผนที่เปิดไม่ได้ */
  notice: ReactNode
  onPercent: (percent: number) => void
  onLocate: () => void
  onPickOnMap: (() => void) | null
  /** พิมพ์ชื่อที่อยู่แทน GPS ใช้ได้ด้วยคีย์บอร์ดและโปรแกรมอ่านจอ */
  onType: () => void
  onChooseCar: () => void
  onList: () => void
  /** null = ไม่มีแผนที่ให้กลับไป */
  onMap: (() => void) | null
  onOpen: (near: Near) => void
  onAbout: () => void
}

/** หน้าแรก: จุดชาร์จรอบตัวและแบตไปได้ถึงไหน */
export function NearPage({ mode, here, locating, car, startPercent, now, stations, chips, onlyReachable, reach, findNear, filtered, notice, onPercent, onLocate, onPickOnMap, onType, onChooseCar, onList, onMap, onOpen, onAbout }: Props) {
  const [expanded, setExpanded] = useState(false)
  const { handlers, afterDrag } = useDrag({ onEnd: (down) => down !== null && setExpanded(down < 0) })
  /** ยังไม่รู้ตำแหน่ง แบตยังไม่มีผลกับอะไรในหน้านี้ */
  const battery = here && car && <StartPercentSlider value={startPercent} reserve={car.reservePercent} onChange={onPercent} />
  const reachNote = reach && reach.km > 0 && <p className="text-note text-muted">{`ยังไม่ดูว่ามีทะเลหรือทางอ้อม ยืนยันแล้วว่าหัวตรงกับรถ ${reach.usable} จุด`}</p>
  const rangeText = reach && reach.km > 0 ? `แบต ${startPercent}% ไปได้ราว ${reach.km.toFixed(0)} กม.` : null
  const count = reach ? (
    <p className="min-w-0 flex-[1_1_10rem] leading-snug">
      <strong className="text-title font-bold">{`${reach.inside.length.toLocaleString('th-TH')} จุด`}</strong> ที่อาจไปถึงได้
      {(mode === 'map' || rangeText === null) && <span className="block text-note text-muted">{rangeText ?? 'แบตเหลือไม่เกินที่อยากเผื่อไว้แล้ว ไปจุดที่ใกล้สุดก่อน'}</span>}
    </p>
  ) : (
    <p className="min-w-0 flex-[1_1_10rem] leading-snug">
      <strong className="text-title font-bold">{`${stations.length.toLocaleString('th-TH')} จุด`}</strong> {filtered ? 'ที่ตรงกับตัวกรอง' : 'ไม่รวมจุดที่มีแต่ AC'}
    </p>
  )
  return (
    <main className={`bg-surface ${mode === 'map' ? 'border-t-[1.5px] border-ink' : 'min-h-full'}`}>
      {mode === 'map' ? (
        <h1 className="sr-only">จุดชาร์จใกล้ฉัน</h1>
      ) : (
        <div className="flex items-center gap-3 min-h-13 bg-sign px-4 py-2 text-surface [--focus:var(--color-surface)]">
          {mode === 'list' && onMap && (
            <button type="button" onClick={onMap} aria-label="กลับไปแผนที่" className="button-round">
              <ChevronLeft aria-hidden size={20} />
            </button>
          )}
          <h1 className="min-w-0 flex-1 text-title font-semibold">จุดชาร์จใกล้ฉัน</h1>
          {here && (
            <button type="button" onClick={onLocate} disabled={locating.status === 'busy'} aria-label="หาตำแหน่งของฉันใหม่" className="button-round disabled:opacity-60">
              <LocateFixed aria-hidden size={20} />
            </button>
          )}
        </div>
      )}
      {mode === 'map' && battery && (
        <button
          type="button"
          {...handlers}
          onClick={(e) => !afterDrag(e.detail) && setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-label="ตั้งแบตตอนนี้"
          className="relative block w-full touch-none py-2.5 -outline-offset-4 after:absolute after:inset-x-0 after:top-0 after:h-11"
        >
          <span className="grip" />
        </button>
      )}
      <div className={`mx-auto grid max-w-[37.5rem] gap-3 px-4 ${mode !== 'map' ? 'pt-3 pb-7' : battery ? 'pb-3' : 'py-3'}`}>
        {notice}
        {!car && (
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
              <List aria-hidden size={20} />
              ดูรายการ
            </button>
          )}
        </div>
        {mode === 'map' && expanded && (
          <div className="appear grid gap-3">
            {battery}
            {reachNote}
          </div>
        )}
        {mode !== 'map' && battery && (
          <Fold title={rangeText ?? `แบตตอนนี้ ${startPercent}%`}>
            {battery}
            {reachNote}
          </Fold>
        )}
        {!here && locating.status === 'idle' && (
          <>
            <button type="button" onClick={onLocate} className="button-main mb-1.5">
              <LocateFixed aria-hidden size={20} />
              หาจุดชาร์จใกล้ฉัน
            </button>
            <LocatePrivacy />
          </>
        )}
        {!here && locating.status !== 'busy' && (
          <button type="button" onClick={onType} className="min-h-11 font-medium underline">
            พิมพ์ชื่อที่ที่คุณอยู่แทน
          </button>
        )}
        {mode !== 'map' && (
          <>
            <div className={CHIP_ROW}>{chips}</div>
            {here && <NearestList onlyReachable={onlyReachable} here={here} car={car} startPercent={startPercent} now={now} stations={stations} findNear={findNear} onOpen={onOpen} />}
            {here && <LocatePrivacy />}
            <button type="button" onClick={onAbout} className="flex min-h-11 items-center gap-2 self-start text-left text-note text-info underline">
              <Info aria-hidden size={16} className="shrink-0" />
              เว็บนี้ทำงานยังไง และข้อมูลมาจากไหน
            </button>
          </>
        )}
      </div>
    </main>
  )
}

type ListProps = Pick<Props, 'onlyReachable' | 'car' | 'startPercent' | 'now' | 'stations' | 'findNear' | 'onOpen'> & { here: Place }

function NearestList({ onlyReachable, here, car, startPercent, now, stations, findNear, onOpen }: ListProps) {
  const { at } = here
  const candidates = useMemo(() => nearestStations(stations, at), [stations, at])
  const near = useNear(findNear, at, candidates)
  const stale = staleNote(candidates, now)
  const arriveAt = (km: number) => (car ? arrivePercent({ start: startPercent, km }, car.kmPerPercent) : null)
  const rows = near?.list.map((n) => ({ ...n, arrive: arriveAt(n.km) })).filter((n) => !onlyReachable || n.minutes === null || n.arrive === null || n.arrive >= (car?.reservePercent ?? 0))
  const connector = car?.dcConnector ?? null
  return (
    <section>
      <output className="block text-note text-muted">{!rows ? 'กำลังหาระยะขับ' : rows.length === 0 ? 'ไม่มีจุดที่ตรงกับตัวกรอง ลองเอาตัวกรองออก' : `${rows.length} จุดที่ใกล้สุดจาก${here.name}`}</output>
      {rows && rows.length > 0 && stale && <p className="text-note text-muted">{stale}</p>}
      {near?.estimated && (
        <div className="mt-2">
          <Caution>หาระยะตามถนนไม่ได้ตอนนี้ จึงบอกแบตไม่ได้ ระยะเป็นค่าประมาณจากเส้นตรง</Caution>
        </div>
      )}
      <ul className="mt-1.5 divide-y divide-line border-t border-line">
        {rows?.map((n) => (
          <li key={n.station.key}>
            <button type="button" onClick={() => onOpen(n)} className="flex w-full flex-wrap items-center justify-end gap-x-3 rounded-control py-2.5 text-left hover:bg-ground">
              <span className="min-w-0 flex-[1_1_11rem]">
                <span className="block text-lead leading-snug font-semibold">{shortName(n.station)}</span>
                <PowerLine station={n.station} connector={connector} />
                <span className="block">{driveText(n, n.minutes === null)}</span>
                {n.station.operator !== null && <span className="block text-note text-muted">{n.station.operator}</span>}
                <PlaceLine station={n.station} />
                {stationWarnings(n.station, connector).map((w) => (
                  <span key={w} className="block text-note text-unsure">
                    {shortWarning(n.station, w)}
                  </span>
                ))}
              </span>
              {car && n.minutes !== null && <ArriveNumber trip={car} arrive={n.arrive} />}
            </button>
          </li>
        ))}
      </ul>
      {rows && rows.length > 0 && (
        <Fold title="คิดระยะและแบตยังไง">
          <p className="text-note text-muted">{`วัดจาก${here.name} ${here.detail} ตามถนนจริง แบตคิดบนทางราบ แตะจุดเพื่อคิดรวมทางขึ้นเขา เวลาไม่รวมรถติด`}</p>
        </Fold>
      )}
    </section>
  )
}
