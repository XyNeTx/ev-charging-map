import { Check } from 'lucide-react'
import type { StationFilter } from '../application/plan-view.ts'

const TOGGLES = [
  { key: 'hub', label: '4 หัวขึ้นไป' },
  { key: 'fast', label: '150 kW ขึ้นไป' },
  { key: 'verified', label: 'ยืนยันแล้ว' },
] as const

type ToggleProps = { label: string; checked: boolean; onChange: (checked: boolean) => void }

/** เครื่องหมายถูกบอกว่าเลือกอยู่ ไม่ใช้สีอย่างเดียว */
const Mark = () => <Check aria-hidden size={16} strokeWidth={3} className="pin hidden shrink-0 group-has-checked:block" />

/** ชิปแถวเดียว จอเล็กเลื่อนข้าง จอกว้างไม่มีนิ้วให้ปัดจึงขึ้นบรรทัดใหม่ เว้นบนล่างให้พื้นที่แตะและกรอบ focus */
export const CHIP_ROW = '-mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] lg:flex-wrap'

const CHIP = 'group button-soft chip max-w-full shrink-0 cursor-pointer has-checked:bg-caution has-focus-visible:outline-4 has-focus-visible:outline-offset-3'

export const FilterToggle = ({ label, checked, onChange }: ToggleProps) => (
  <label className={CHIP}>
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
    <Mark />
    {label}
  </label>
)

/** เลือกได้อันเดียวในกลุ่ม */
export const FilterChoice = ({ group, label, checked, onChoose }: { group: string; label: string; checked: boolean; onChoose: () => void }) => (
  <label className={CHIP}>
    <input type="radio" name={group} checked={checked} onChange={onChoose} className="sr-only" />
    <Mark />
    {label}
  </label>
)

type Props = { filter: StationFilter; operators: readonly string[]; onChange: (filter: StationFilter) => void }

export function StationFilters({ filter, operators, onChange }: Props) {
  return (
    <fieldset className={CHIP_ROW}>
      <legend className="sr-only">กรองจุดชาร์จ</legend>
      {TOGGLES.map(({ key, label }) => (
        <FilterToggle key={key} label={label} checked={filter[key]} onChange={(checked) => onChange({ ...filter, [key]: checked })} />
      ))}
      {operators.length > 1 && (
        <select aria-label="ผู้ให้บริการ" value={filter.operator ?? ''} onChange={(e) => onChange({ ...filter, operator: e.target.value === '' ? null : e.target.value })} className="button-soft min-h-11! shrink-0">
          <option value="">ผู้ให้บริการทั้งหมด</option>
          {operators.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      )}
    </fieldset>
  )
}
