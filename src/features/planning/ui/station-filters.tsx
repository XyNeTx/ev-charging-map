import type { ReactNode } from 'react'
import type { StationFilter } from '../application/plan-view.ts'

const TOGGLES = [
  { key: 'hub', label: '4 หัวขึ้นไป' },
  { key: 'fast', label: '150 kW ขึ้นไป' },
  { key: 'verified', label: 'ยืนยันแล้ว' },
] as const

type ToggleProps = { label: string; checked: boolean; onChange: (checked: boolean) => void }

export const FilterToggle = ({ label, checked, onChange }: ToggleProps) => (
  <label className="button-soft cursor-pointer has-checked:bg-caution has-disabled:opacity-60 has-focus-visible:outline-4 has-focus-visible:outline-offset-3">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
    {label}
  </label>
)

type Props = { filter: StationFilter; operators: readonly string[]; disabled?: boolean; onChange: (filter: StationFilter) => void; children?: ReactNode }

export function StationFilters({ filter, operators, disabled = false, onChange, children }: Props) {
  return (
    <fieldset disabled={disabled} className="mt-3 flex min-w-0 flex-wrap gap-2">
      <legend className="sr-only">กรองจุดชาร์จ</legend>
      {TOGGLES.map(({ key, label }) => (
        <FilterToggle key={key} label={label} checked={filter[key]} onChange={(checked) => onChange({ ...filter, [key]: checked })} />
      ))}
      {children}
      {operators.length > 1 && (
        <select aria-label="ผู้ให้บริการ" value={filter.operator ?? ''} onChange={(e) => onChange({ ...filter, operator: e.target.value === '' ? null : e.target.value })} className="button-soft max-w-full min-w-0">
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
