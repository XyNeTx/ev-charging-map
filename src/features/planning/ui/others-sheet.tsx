import { Plus } from 'lucide-react'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { canUse } from '../../stations/domain/usable.ts'
import { shortName } from '../../stations/ui/labels.ts'
import type { Segment } from '../application/plan-view.ts'
import type { OnRoute } from '../domain/along.ts'
import type { Trip } from '../domain/trip.ts'
import { ArriveNumber, PointSummary } from './point-summary.tsx'

type Props = { trip: Trip; segment: Segment; onOpen: (point: OnRoute) => void; onAdd: (point: OnRoute) => void; onClose: () => void }

/** จุดชาร์จอื่นในช่วงก่อนถึงจุดแวะ */
export function OthersSheet({ trip, segment, onOpen, onAdd, onClose }: Props) {
  const usable = segment.points.filter((p) => canUse(p.point.station, trip.dcConnector))
  const others = segment.points.length - usable.length
  return (
    <Sheet title="จุดอื่นระหว่างทาง" onClose={onClose}>
      <p>{`ช่วงนี้ขับ ${segment.driveKm.toFixed(0)} กม. กดบวกเพื่อแวะเพิ่ม`}</p>
      <ul className="mt-2 divide-y divide-line">
        {usable.map(({ point, arrive }) => (
          <li key={`${point.station.key} ${point.leg}`}>
            <StationRow trip={trip} point={point} arrive={arrive} onOpen={onOpen} onAdd={onAdd} />
          </li>
        ))}
        {others > 0 && <li className="py-3 text-note text-muted">{`อีก ${others} จุดใช้กับรถคันนี้ไม่ได้ ปิดอยู่ ไม่เปิดให้คนทั่วไป หรือไม่รู้ชนิดหัวชาร์จ`}</li>}
      </ul>
    </Sheet>
  )
}

type StationRowProps = { trip: Trip; point: OnRoute; arrive: number | null; onOpen: (point: OnRoute) => void; onAdd: (point: OnRoute) => void }

function StationRow({ trip, point, arrive, onOpen, onAdd }: StationRowProps) {
  const name = shortName(point.station)
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 py-3">
      <button type="button" onClick={() => onOpen(point)} className="min-w-0 flex-[1_1_8rem] text-left">
        <PointSummary trip={trip} point={point} />
      </button>
      <ArriveNumber trip={trip} arrive={arrive} />
      {arrive !== null && arrive > 0 && (
        <button type="button" onClick={() => onAdd(point)} aria-label={`แวะ ${name}`} className="button-round border-sign bg-sign text-surface">
          <Plus aria-hidden size={24} strokeWidth={3} />
        </button>
      )}
    </div>
  )
}
