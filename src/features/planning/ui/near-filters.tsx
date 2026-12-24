import { SlidersHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Fold } from '../../../shared/ui/fold.tsx'
import { Sheet, SheetFooter } from '../../../shared/ui/sheet.tsx'
import type { Connector } from '../../stations/domain/schema.ts'
import { connectorName } from '../../stations/ui/labels.ts'
import { activeFilters, NO_NEAR_FILTER, type BrandChoice, type NearFilter } from '../application/near-filter.ts'
import { FilterChoice, FilterToggle } from './station-filters.tsx'

type Common = {
  filter: NearFilter
  /** null = ยังไม่ได้เลือกรถ */
  connector: Connector | null
  /** รู้ตำแหน่งและรถแล้ว จึงบอกได้ว่าไปถึงไหม */
  canReach: boolean
  onChange: (filter: NearFilter) => void
}

/** เพิ่มหรือเอาออกจากรายการที่เลือก */
const toggle = <T,>(list: readonly T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((x) => x !== item))

const FAST_KW = 100

/** ตัวกรองที่ใช้บ่อย กับปุ่มเปิดตัวกรองทั้งหมด */
export function NearChips({ filter, connector, canReach, onChange, onOpen }: Common & { onOpen: () => void }) {
  const active = activeFilters(filter)
  return (
    <>
      <button type="button" onClick={onOpen} className={`button-soft chip shrink-0 ${active > 0 ? 'bg-caution!' : ''}`}>
        <SlidersHorizontal aria-hidden size={20} />
        {`ตัวกรอง${active > 0 ? ` ${active}` : ''}`}
      </button>
      {canReach && <FilterToggle label="อาจไปถึงได้" checked={filter.reachable} onChange={(reachable) => onChange({ ...filter, reachable })} />}
      {connector !== null && <FilterToggle label="ใช้กับรถฉัน" checked={filter.heads.includes('car')} onChange={(on) => onChange({ ...filter, heads: toggle(filter.heads, 'car', on) })} />}
      <FilterToggle label="มีของกิน" checked={filter.food} onChange={(food) => onChange({ ...filter, food })} />
      <FilterToggle label={`${FAST_KW} kW+`} checked={filter.minKw === FAST_KW} onChange={(on) => onChange({ ...filter, minKw: on ? FAST_KW : 0 })} />
      <FilterToggle label="ยืนยันแล้ว" checked={filter.verified} onChange={(verified) => onChange({ ...filter, verified })} />
    </>
  )
}

const SPEEDS = [0, 50, 100, 150]
const HEADS = [0, 2, 4]
const FIRST_BRANDS = 6

type SheetProps = Common & {
  brands: readonly BrandChoice[]
  /** จำนวนจุดที่เหลือหลังกรอง */
  left: number
  onClose: () => void
}

/** ทุกตัวกรองมีผลทันที ปุ่มล่างแค่ปิดแผ่น */
export function NearFilterSheet({ filter, connector, canReach, brands, left, onChange, onClose }: SheetProps) {
  const [allBrands, setAllBrands] = useState(false)
  // เจ้าที่เลือกไว้ต้องเห็นเสมอ แม้อยู่ในส่วนที่ซ่อน
  const shown = brands.filter((b, i) => allBrands || i < FIRST_BRANDS || filter.brands.includes(b.id))
  const headToggle = (kind: NearFilter['heads'][number], label: string) => <FilterToggle label={label} checked={filter.heads.includes(kind)} onChange={(on) => onChange({ ...filter, heads: toggle(filter.heads, kind, on) })} />
  const placeToggle = (kind: NearFilter['places'][number], label: string) => <FilterToggle label={label} checked={filter.places.includes(kind)} onChange={(on) => onChange({ ...filter, places: toggle(filter.places, kind, on) })} />
  return (
    <Sheet title="ตัวกรอง" onClose={onClose}>
      <div className="grid gap-3">
        {canReach && (
          <Group name="แบต">
            <FilterToggle label="อาจไปถึงได้ด้วยแบตตอนนี้" checked={filter.reachable} onChange={(reachable) => onChange({ ...filter, reachable })} />
          </Group>
        )}
        <Group name="หัวชาร์จ" note={connector === null ? 'ปกติซ่อนจุดที่มีแต่ AC เลือกรถก่อน จึงกรองหัวที่ใช้กับรถได้' : 'ปกติซ่อนจุดที่มีแต่ AC เลือกได้หลายแบบ'}>
          {connector !== null && headToggle('car', `ใช้กับรถฉันได้ (${connectorName(connector)})`)}
          {connector !== null && headToggle('unknown', 'ไม่รู้ชนิดหัว')}
          {headToggle('ac', 'AC ชาร์จค้างคืน')}
        </Group>
        <Group name="ความเร็ว">
          {SPEEDS.map((kw) => (
            <FilterChoice key={kw} group="speed" label={kw === 0 ? 'ทั้งหมด' : `${kw} kW+`} checked={filter.minKw === kw} onChoose={() => onChange({ ...filter, minKw: kw })} />
          ))}
        </Group>
        <Group name="จำนวนหัว" picked={filter.minHeads === 0 ? 0 : 1}>
          {HEADS.map((n) => (
            <FilterChoice key={n} group="heads" label={n === 0 ? 'ทั้งหมด' : `${n} หัว+`} checked={filter.minHeads === n} onChoose={() => onChange({ ...filter, minHeads: n })} />
          ))}
        </Group>
        <Group name="ผู้ให้บริการ" picked={filter.brands.length}>
          {shown.map(({ id, name, stations }) => (
            <FilterToggle key={id} label={`${name} ${stations.toLocaleString('th-TH')}`} checked={filter.brands.includes(id)} onChange={(on) => onChange({ ...filter, brands: toggle(filter.brands, id, on) })} />
          ))}
          {!allBrands && brands.length > FIRST_BRANDS && (
            <button type="button" onClick={() => setAllBrands(true)} className="button-soft chip">
              {`ดูทั้งหมด ${brands.length} เจ้า`}
            </button>
          )}
        </Group>
        <Group name="สถานที่" picked={filter.places.length}>
          {placeToggle('gas', 'ปั๊มน้ำมัน')}
          {placeToggle('mall', 'ห้าง')}
          {placeToggle('convenience', 'ร้านสะดวกซื้อ')}
          {placeToggle('hotel', 'โรงแรม')}
        </Group>
        <Group name="มีของกิน เปิด 24 ชม. ยืนยันแล้ว" picked={[filter.food, filter.allDay, filter.verified].filter(Boolean).length}>
          <FilterToggle label="มีของกินใกล้ๆ" checked={filter.food} onChange={(food) => onChange({ ...filter, food })} />
          <FilterToggle label="เปิด 24 ชม." checked={filter.allDay} onChange={(allDay) => onChange({ ...filter, allDay })} />
          <FilterToggle label="ยืนยันแล้ว" checked={filter.verified} onChange={(verified) => onChange({ ...filter, verified })} />
        </Group>
        <p className="text-note text-muted">จุดที่เราไม่รู้ข้อมูลเรื่องไหน จะไม่ขึ้นเมื่อกรองเรื่องนั้น</p>
        <SheetFooter>
          <button type="button" onClick={onClose} className="button-main">
            {`ดู ${left.toLocaleString('th-TH')} จุด`}
          </button>
          {activeFilters(filter) > 0 && (
            <button type="button" onClick={() => onChange(NO_NEAR_FILTER)} className="min-h-11 font-medium underline">
              ล้างทั้งหมด
            </button>
          )}
        </SheetFooter>
      </div>
    </Sheet>
  )
}

type GroupProps = { name: string; note?: string; /** จำนวนที่เลือกไว้ในกลุ่มที่พับได้ ไม่ใส่ = กางตลอด */ picked?: number; children: ReactNode }

function Group({ name, note, picked, children }: GroupProps) {
  const choices = (
    <fieldset className="min-w-0">
      <legend className={picked === undefined ? 'mb-1.5 font-semibold' : 'sr-only'}>
        {name}
        {note !== undefined && <span className="ml-2 text-note font-normal text-muted">{note}</span>}
      </legend>
      <div className="flex flex-wrap gap-2 py-1">{children}</div>
    </fieldset>
  )
  if (picked === undefined) return choices
  return (
    <Fold title={`${name}${picked > 0 ? ` เลือกไว้ ${picked}` : ''}`} open={picked > 0}>
      {choices}
    </Fold>
  )
}
