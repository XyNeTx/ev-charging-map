import type { ReactNode } from 'react'
import type { MapStation } from '../domain/merge.ts'
import type { Connector } from '../domain/schema.ts'
import { matchingChargers } from '../domain/usable.ts'
import { accessNote, dataDate, describeChargers, hoursText, SOURCE_NAMES } from './labels.ts'

const UNKNOWN = 'ไม่ทราบ'

type Props = { station: MapStation; connector: Connector | null; maxDcKw: number | null; /** null = ไม่ได้ดูจากทริป */ road: string | null }

function chargingPower(station: MapStation, connector: Connector | null, maxDcKw: number | null): string {
  const known = matchingChargers(station, connector).flatMap((c) => (c.kw === null ? [] : [c.kw]))
  const cabinets = matchingChargers(station, connector).flatMap((c) => c.cabinetKw ?? [])
  if (known.length === 0) return cabinets.length > 0 ? `ตู้ ${Math.max(...cabinets)} kW ไม่ทราบกำลังต่อหัว` : UNKNOWN
  const best = Math.max(...known)
  return `${Math.min(best, maxDcKw ?? best)} kW ต่อหัว เป็นค่าสูงสุด ไม่ใช่ความเร็วจริง`
}

export function StationFacts({ station: s, connector, maxDcKw, road }: Props) {
  const own = s.verified ? s.station : null
  return (
    <dl className="divide-y divide-line">
      <Fact name="ที่ตั้ง">{s.placeName ?? UNKNOWN}</Fact>
      {road !== null && <Fact name="จากเส้นทาง">{road}</Fact>}
      <Fact name="หัวชาร์จ">{describeChargers(s.chargers)}</Fact>
      {connector !== null && <Fact name="กำลังที่รถใช้ได้">{chargingPower(s, connector, maxDcKw)}</Fact>}
      <Fact name="การเข้าใช้">{accessNote(s)}</Fact>
      <Fact name="เวลาเปิด">{s.openHours === null ? UNKNOWN : hoursText(s.openHours)}</Fact>
      <Fact name="ที่มา">
        {dataDate(s)}
        {own ? (
          own.sources.map((source) => (
            <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="block underline">
              {source.publisher}
            </a>
          ))
        ) : (
          !s.verified &&
          (s.from === 'osm' || s.from === 'clubcharge') && (
            <a href={s.from === 'osm' ? `https://www.openstreetmap.org/${s.key}` : 'https://clubcharge.net'} target="_blank" rel="noreferrer" className="block underline">
              {`ดูใน ${SOURCE_NAMES[s.from]}`}
            </a>
          )
        )}
      </Fact>
      {own?.parkingNote && <Fact name="ที่จอด">{own.parkingNote}</Fact>}
      {own?.note && <Fact name="หมายเหตุ">{own.note}</Fact>}
    </dl>
  )
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-3 py-3">
      <dt className="w-28 text-muted">{name}</dt>
      <dd className="min-w-0 flex-[1_1_10rem]">{children}</dd>
    </div>
  )
}
