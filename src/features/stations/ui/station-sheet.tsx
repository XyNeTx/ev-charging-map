import type { ReactNode } from 'react'
import { Caution } from '../../../shared/ui/caution.tsx'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import type { MapStation } from '../domain/merge.ts'
import type { Connector } from '../domain/schema.ts'
import { dataDate, forCar, headCount, shortName, stationWarnings, topPower } from './labels.ts'
import { PlaceCard } from './place.tsx'
import { StationFacts } from './station-facts.tsx'
import { StationLinks, type OperatorApp } from './station-links.tsx'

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
  const mine = forCar(station, connector)
  return (
    <Sheet title={shortName(station)} tone="info" onClose={onClose}>
      <div className="grid gap-4">
        <p className="text-muted">
          {station.operator !== null && <span className="block">{station.operator}</span>}
          <span className="block">{dataDate(station)}</span>
        </p>
        {children}
        <dl className="flex flex-wrap gap-2.5 text-center">
          <Figure name="แรงสุด">{topPower(mine) ?? 'ไม่ทราบ'}</Figure>
          <Figure name={mine === station ? 'หัวชาร์จ' : 'หัวที่รถคุณใช้ได้'}>{headCount(mine) ?? 'ไม่ทราบ'}</Figure>
        </dl>
        {warnings.length > 0 && (
          <Caution>
            <ul>
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </Caution>
        )}
        <PlaceCard station={station} />
        <StationLinks station={station} apps={apps} main />
        <StationFacts station={station} connector={connector} maxDcKw={maxDcKw} road={null} />
        <p className="text-note text-muted">ข้อมูลจากการตรวจล่าสุด ไม่ใช่การยืนยันว่าหัวว่างหรือใช้งานได้ตอนนี้</p>
      </div>
    </Sheet>
  )
}

const Figure = ({ name, children }: { name: string; children: string }) => (
  <div className="flex-[1_1_8rem] rounded-[0.875rem] bg-ground p-2.5">
    <dt>{name}</dt>
    <dd className="text-[1.75rem] leading-tight font-bold">{children}</dd>
  </div>
)
