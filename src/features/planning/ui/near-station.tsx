import { useMemo } from 'react'
import type { Place } from '../../places/domain/schema.ts'
import type { FindRoutes } from '../../routing/domain/route.ts'
import { shortName } from '../../stations/ui/labels.ts'
import type { OperatorApp } from '../../stations/ui/station-links.tsx'
import { StationSheet } from '../../stations/ui/station-sheet.tsx'
import type { CarSettings } from '../application/car-settings.ts'
import type { Near } from '../application/near.ts'
import type { FindClimbs } from '../application/route-climbs.ts'
import { arrivePercent } from '../domain/battery.ts'
import { createTrip, evaluate } from '../domain/trip.ts'
import { driveText, percentText } from './point-text.ts'
import { useClimbs } from './use-climbs.ts'
import { useRoutes } from './use-routes.ts'

type Props = {
  near: Near
  here: Place
  car: CarSettings
  startPercent: number
  now: Date
  findRoutes: FindRoutes
  findClimbs: FindClimbs
  apps: readonly OperatorApp[]
  onClose: () => void
}

/** รายละเอียดจุดใกล้ฉัน คิดแบตจากเส้นทางจริงรวมทางขึ้นเขา ระหว่างรอใช้เลขทางราบจากรายการ */
export function NearStation({ near, here, car, startPercent, now, findRoutes, findClimbs, apps, onClose }: Props) {
  const { station } = near
  const to = useMemo<Place>(() => ({ name: shortName(station), detail: '', at: [station.lng, station.lat] }), [station])
  const lookup = useRoutes(findRoutes, here, to, 0)
  // เลือกเส้นที่ระยะตรงกับในรายการ เพราะเวลาขับมาจากเส้นนั้น
  const legs = useMemo(() => (lookup.status === 'ok' ? lookup.routes.toSorted((a, b) => Math.abs(a.distanceKm - near.km) - Math.abs(b.distanceKm - near.km)).slice(0, 1) : null), [lookup, near.km])
  const { climbPercentPer100m, descentPercentPer100m, dcConnector, kmPerPercent, reservePercent } = car
  const climbing = useClimbs(findClimbs, climbPercentPer100m === null ? null : legs, 0)
  const parts = climbing.status === 'ok' ? climbing.climbs : null
  const climb = parts && climbPercentPer100m !== null ? { parts, climbPercentPer100m, descentPercentPer100m: descentPercentPer100m ?? 0 } : null
  const arrive = legs ? evaluate(createTrip(legs, [], { startPercent, reservePercent, dcConnector, kmPerPercent, now, climb }), []).end.arrive : arrivePercent({ start: startPercent, km: near.km }, kmPerPercent)
  const waiting = lookup.status === 'loading' || climbing.status === 'loading'
  const climbM = parts?.reduce((sum, c) => sum + c.climbM, 0) ?? 0
  return (
    <StationSheet station={station} connector={dcConnector} maxDcKw={car.maxDcKw} apps={apps} onClose={onClose}>
      <div className="rounded-[0.875rem] bg-ground p-2.5 text-center">
        <p>มาถึงแบตเหลือ</p>
        <p className={`text-[2.5rem] leading-tight font-bold ${arrive !== null && arrive >= reservePercent ? '' : 'text-danger'}`}>{percentText(arrive)}</p>
        <p className="font-medium">{driveText({ ...near, km: legs?.[0]?.distanceKm ?? near.km }, legs === null && near.minutes === null)}</p>
        <output className="block text-note text-muted">{waiting ? 'กำลังรวมทางขึ้นเขา' : `ออกด้วยแบต ${startPercent}% ${climb ? `รวมทางขึ้นเขา ${Math.round(climbM).toLocaleString('th-TH')} ม. แล้ว` : 'คิดบนทางราบ ยังไม่รวมทางขึ้นเขา'}`}</output>
      </div>
    </StationSheet>
  )
}
