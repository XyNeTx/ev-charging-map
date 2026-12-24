import type { ReactNode } from 'react'
import { Caution } from '../../../shared/ui/caution.tsx'
import { Sheet, SheetFooter } from '../../../shared/ui/sheet.tsx'
import type { MapStation } from '../domain/merge.ts'
import type { Connector } from '../domain/schema.ts'
import { dataDate, shortName, stationWarnings } from './labels.ts'
import { PlaceCard } from './place.tsx'
import { PowerFigures, StationFacts } from './station-facts.tsx'
import { NavigateLink, StationLinks, type OperatorApp } from './station-links.tsx'

type Props = {
  station: MapStation
  /** null = ยังไม่ได้เลือกรถ */
  connector: Connector | null
  maxDcKw: number | null
  apps: readonly OperatorApp[]
  onClose: () => void
  children?: ReactNode
}

/** รายละเอียดจุดชาร์จที่ไม่เกี่ยวกับทริป children = เรื่องการเดินทางไปที่นั่น */
export function StationSheet({ station, connector, maxDcKw, apps, onClose, children }: Props) {
  const warnings = stationWarnings(station, connector)
  return (
    <Sheet title={shortName(station)} tone="info" onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-note text-muted">{[station.operator, dataDate(station)].filter((x) => x !== null).join(' · ')}</p>
        {warnings.length > 0 && (
          <Caution>
            <ul>
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </Caution>
        )}
        {children}
        <PowerFigures station={station} connector={connector} />
        <PlaceCard station={station} />
        <div>
          <StationLinks station={station} apps={apps} />
        <StationFacts station={station} connector={connector} maxDcKw={maxDcKw} road={null} />
        </div>
        <p className="text-note text-muted">ข้อมูลจากการตรวจล่าสุด ไม่ใช่การยืนยันว่าหัวว่างหรือใช้งานได้ตอนนี้</p>
        <SheetFooter>
          <NavigateLink station={station} main />
        </SheetFooter>
      </div>
    </Sheet>
  )
}
