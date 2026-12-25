import type { ReactNode } from 'react'
import { shortName, shortWarning } from '../../stations/ui/labels.ts'
import { PlaceLine } from '../../stations/ui/place.tsx'
import { PowerLine } from '../../stations/ui/station-facts.tsx'
import type { OnRoute } from '../domain/along.ts'
import type { Trip } from '../domain/trip.ts'
import { percentText, pointWarnings, whereText } from './point-text.ts'

/** ชื่อ หัวชาร์จ และคำเตือนของจุดในรายการ */
export function PointSummary({ trip, point, children }: { trip: Trip; point: OnRoute; children?: ReactNode }) {
  return (
    <>
      <span className="block leading-snug font-medium">{shortName(point.station)}</span>
      {children}
      <PowerLine station={point.station} connector={trip.dcConnector} />
      <span className="block text-note text-muted">{whereText(point, trip)}</span>
      <PlaceLine station={point.station} />
      {pointWarnings(point, trip).map((w) => (
        <span key={w} className="block text-note text-unsure">
          {shortWarning(point.station, w)}
        </span>
      ))}
    </>
  )
}

export function ArriveNumber({ trip, arrive }: { trip: Pick<Trip, 'reservePercent'>; arrive: number | null }) {
  const low = arrive === null || arrive < trip.reservePercent
  return (
    <span className="shrink-0 text-right text-note leading-tight">
      ถึงเหลือ <span className={`block font-semibold ${arrive !== null && arrive > 0 ? 'text-title' : 'text-lead'} ${low ? 'text-danger' : ''}`}>{percentText(arrive)}</span>
    </span>
  )
}
