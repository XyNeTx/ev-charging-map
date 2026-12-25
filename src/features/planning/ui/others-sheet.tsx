import { Plus } from 'lucide-react'
import { Fold } from '../../../shared/ui/fold.tsx'
import { MoreList } from '../../../shared/ui/more-list.tsx'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { canAdd, canUse } from '../../stations/domain/usable.ts'
import { shortName } from '../../stations/ui/labels.ts'
import type { Segment } from '../application/plan-view.ts'
import type { OnRoute } from '../domain/along.ts'
import type { Trip } from '../domain/trip.ts'
import { ArriveNumber, PointSummary } from './point-summary.tsx'

type Props = { trip: Trip; segment: Segment; onOpen: (point: OnRoute) => void; onAdd: (point: OnRoute) => void; onClose: () => void }

/** จุดชาร์จอื่นในช่วงก่อนถึงจุดแวะ */
export function OthersSheet({ trip, segment, onOpen, onAdd, onClose }: Props) {
  const usable = segment.points.filter((p) => canUse(p.point.station, trip.dcConnector))
  const unknown = segment.points.filter((p) => canAdd(p.point.station, trip.dcConnector) && !canUse(p.point.station, trip.dcConnector))
  const others = segment.points.length - usable.length - unknown.length
  const list = (points: Segment['points']) => (
    <MoreList items={points} keyOf={({ point }) => `${point.station.key} ${point.leg}`}>
      {({ point, arrive }) => <StationRow trip={trip} point={point} arrive={arrive} onOpen={onOpen} onAdd={onAdd} />}
    </MoreList>
  )
  return (
    <Sheet title="จุดอื่นระหว่างทาง" onClose={onClose}>
      <p>{`ช่วงนี้ขับ ${segment.driveKm.toFixed(0)} กม. กดบวกเพื่อแวะเพิ่ม`}</p>
      {usable.length > 0 && list(usable)}
      {unknown.length > 0 && (
        <Fold title={`ไม่รู้ชนิดหัวชาร์จ ${unknown.length} จุด`} open={usable.length === 0}>
          <p className="text-note text-muted">อาจใช้กับรถคันนี้ไม่ได้ เช็กในแอปผู้ให้บริการก่อนเพิ่ม</p>
          {list(unknown)}
        </Fold>
      )}
      {others > 0 && <p className="py-3 text-note text-muted">{`อีก ${others} จุดใช้กับรถคันนี้ไม่ได้ ปิดอยู่ หรือไม่เปิดให้คนทั่วไป`}</p>}
    </Sheet>
  )
}

type StationRowProps = { trip: Trip; point: OnRoute; arrive: number | null; onOpen: (point: OnRoute) => void; onAdd: (point: OnRoute) => void }

function StationRow({ trip, point, arrive, onOpen, onAdd }: StationRowProps) {
  const name = shortName(point.station)
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 py-2.5">
      <button type="button" onClick={() => onOpen(point)} className="min-w-0 flex-[1_1_8rem] rounded-control text-left hover:bg-ground">
        <PointSummary trip={trip} point={point} />
      </button>
      <ArriveNumber trip={trip} arrive={arrive} />
      {arrive !== null && arrive > 0 && (
        <button type="button" onClick={() => onAdd(point)} aria-label={`แวะ ${name}`} className="button-round border-sign bg-sign text-surface">
          <Plus aria-hidden size={20} strokeWidth={3} />
        </button>
      )}
    </div>
  )
}
