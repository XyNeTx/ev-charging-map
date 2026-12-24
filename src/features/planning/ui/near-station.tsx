import { useMemo, useState } from 'react'
import { Caution } from '../../../shared/ui/caution.tsx'
import type { Place } from '../../places/domain/schema.ts'
import type { FindRoutes } from '../../routing/domain/route.ts'
import { shortName } from '../../stations/ui/labels.ts'
import type { OperatorApp } from '../../stations/ui/station-links.tsx'
import { StationSheet } from '../../stations/ui/station-sheet.tsx'
import type { CarSettings } from '../application/car-settings.ts'
import type { Near } from '../application/near.ts'
import type { FindClimbs } from '../application/route-climbs.ts'
import { arrivePercent, straightKm } from '../domain/battery.ts'
import { createTrip, evaluate } from '../domain/trip.ts'
import { driveText, percentText } from './point-text.ts'
import { RouteNotices } from './trip-answer.tsx'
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

/** รายละเอียดจุดใกล้ฉัน คิดแบตจากเส้นทางจริงรวมทางขึ้นเขา รู้แค่ระยะเส้นตรงจะไม่บอกแบต เพราะอาจมีทะเลหรือภูเขากั้น */
export function NearStation({ near, here, car, startPercent, now, findRoutes, findClimbs, apps, onClose }: Props) {
  const { station } = near
  const [attempt, setAttempt] = useState(0)
  const to = useMemo<Place>(() => ({ name: shortName(station), detail: '', at: [station.lng, station.lat] }), [station])
  const lookup = useRoutes(findRoutes, here, to, attempt)
  // เลือกเส้นที่ระยะตรงกับในรายการ เพราะเวลาขับมาจากเส้นนั้น
  const legs = useMemo(() => (lookup.status === 'ok' ? lookup.routes.toSorted((a, b) => Math.abs(a.distanceKm - near.km) - Math.abs(b.distanceKm - near.km)).slice(0, 1) : null), [lookup, near.km])
  const { climbPercentPer100m, descentPercentPer100m, dcConnector, kmPerPercent, reservePercent } = car
  const climbing = useClimbs(findClimbs, climbPercentPer100m === null ? null : legs, 0)
  const parts = climbing.status === 'ok' ? climbing.climbs : null
  const climb = parts && climbPercentPer100m !== null ? { parts, climbPercentPer100m, descentPercentPer100m: descentPercentPer100m ?? 0 } : null
  const end = legs && evaluate(createTrip(legs, [], { startPercent, reservePercent, dcConnector, kmPerPercent, now, climb }), []).end
  const roadKm = legs?.[0]?.distanceKm ?? (near.minutes === null ? null : near.km)
  const noRoad = lookup.status === 'no-route' || lookup.status === 'too-far-from-road'
  const arrive = end ? (end.status === 'unreachable' ? null : end.arrive) : roadKm === null ? null : arrivePercent({ start: startPercent, km: roadKm }, kmPerPercent)
  const known = roadKm !== null && !noRoad
  const climbM = parts?.reduce((sum, c) => sum + c.climbM, 0) ?? 0
  const busy = lookup.status === 'loading' ? 'กำลังหาเส้นทาง' : climbing.status === 'loading' ? 'กำลังรวมทางขึ้นเขา' : null
  return (
    <StationSheet station={station} connector={dcConnector} maxDcKw={car.maxDcKw} apps={apps} onClose={onClose}>
      <div className="rounded-control bg-ground px-2.5 py-1.5 text-center">
        <p className="text-note">มาถึงแบตเหลือ</p>
        {known ? (
          <>
            <p className={`text-[1.875rem] leading-tight font-bold ${arrive !== null && arrive >= reservePercent ? '' : 'text-danger'}`}>{percentText(arrive)}</p>
            <p className="font-medium">{driveText({ ...near, km: roadKm }, false)}</p>
          </>
        ) : (
          <>
            <p className="text-[1.5rem] leading-tight font-bold text-muted">{busy ? '…' : 'ไม่รู้'}</p>
            <p className="font-medium">{`เส้นตรง ${straightKm(near.km).toFixed(near.km < 13 ? 1 : 0)} กม.`}</p>
          </>
        )}
        <output className="block text-note text-muted">{busy ?? (known ? `ออกด้วยแบต ${startPercent}% ${climb ? `รวมทางขึ้นเขา ${Math.round(climbM).toLocaleString('th-TH')} ม. แล้ว` : 'คิดบนทางราบ ยังไม่รวมทางขึ้นเขา'}` : '')}</output>
      </div>
      {noRoad && <Caution>ไม่มีเส้นทางขับรถจากที่นี่ไปจุดนี้</Caution>}
      {lookup.status === 'failed' && !known && (
        <Caution>
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-[1_1_9rem]">หาเส้นทางไม่ได้ จึงไม่รู้ว่าไปถึงไหม เช็กระยะในแอปนำทางก่อนไป</p>
            <button type="button" onClick={() => setAttempt(attempt + 1)} className="button-soft">
              ลองใหม่
            </button>
          </div>
        </Caution>
      )}
      {legs && end && lookup.status === 'ok' && (
        <>
          {end.status === 'low' && arrive !== null && arrive >= reservePercent && <Caution>{`ระหว่างทางบนเขาแบตเหลือน้อยกว่า ${reservePercent}%`}</Caution>}
          <RouteNotices
            routes={legs}
            offRoad={[
              { name: here.name, km: lookup.snapKm.from },
              { name: to.name, km: lookup.snapKm.to },
            ]}
          />
        </>
      )}
    </StationSheet>
  )
}
