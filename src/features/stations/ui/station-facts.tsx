import { Zap } from 'lucide-react'
import type { ReactNode } from 'react'
import { Fold } from '../../../shared/ui/fold.tsx'
import type { MapStation } from '../domain/merge.ts'
import type { Connector } from '../domain/schema.ts'
import { matchingChargers } from '../domain/usable.ts'
import { accessNote, dataDate, describeChargers, forCar, headCount, hoursText, NO_POWER, powerText, SOURCE_NAMES, topPower } from './labels.ts'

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
    <Fold title="ข้อมูลจุดชาร์จและที่มา">
      <dl className="divide-y divide-line">
        <Fact name="ที่ตั้ง">{s.placeName ?? UNKNOWN}</Fact>
        {road !== null && <Fact name="จากเส้นทาง">{road}</Fact>}
        <Fact name="หัวชาร์จ">{`${describeChargers(s.chargers)}${s.outsidePower ? ' (กำลังไฟและจำนวนหัว DC จากแหล่งภายนอก)' : ''}${s.networkConnector ? ' (ชนิดหัวจากสถิติทั้งเครือข่ายของ EVAT ไม่ใช่รายสาขา)' : ''}`}</Fact>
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
            s.from === 'osm' && (
              <a href={`https://www.openstreetmap.org/${s.key}`} target="_blank" rel="noreferrer" className="block underline">
                {`ดูใน ${SOURCE_NAMES[s.from]}`}
              </a>
            )
          )}
        </Fact>
        {own?.parkingNote && <Fact name="ที่จอด">{own.parkingNote}</Fact>}
        {own?.note && <Fact name="หมายเหตุ">{own.note}</Fact>}
      </dl>
    </Fold>
  )
}

/** บรรทัดในรายการและการ์ด: แรงสุดและจำนวนหัว */
export function PowerLine({ station, connector }: Pick<Props, 'station' | 'connector'>) {
  const text = powerText(station, connector)
  return (
    <span className={`flex items-center gap-1 leading-snug ${text === NO_POWER ? 'text-note' : 'font-semibold'}`}>
      <Zap aria-hidden size={16} className="shrink-0" />
      {text}
    </span>
  )
}

/** แรงแค่ไหนและมีกี่หัว ไม่รู้ทั้งคู่เหลือบรรทัดเดียว */
export function PowerFigures({ station, connector }: Pick<Props, 'station' | 'connector'>) {
  const mine = forCar(station, connector)
  const power = topPower(mine)
  const heads = headCount(mine)
  if (power === null && heads === null) return <p className="text-muted">{NO_POWER}</p>
  return (
    <dl className="flex flex-wrap gap-2 text-center">
      <Figure name="แรงสุด">{power ?? UNKNOWN}</Figure>
      <Figure name={mine === station ? 'หัวชาร์จ' : 'หัวที่รถคุณใช้ได้'}>{heads ?? UNKNOWN}</Figure>
    </dl>
  )
}

const Figure = ({ name, children }: { name: string; children: string }) => (
  <div className="flex-[1_1_8rem] rounded-control bg-ground px-2.5 py-1.5">
    <dt className="text-note">{name}</dt>
    <dd className="text-title font-bold">{children}</dd>
  </div>
)

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-3 py-2">
      <dt className="w-28 text-muted">{name}</dt>
      <dd className="min-w-0 flex-[1_1_10rem]">{children}</dd>
    </div>
  )
}
