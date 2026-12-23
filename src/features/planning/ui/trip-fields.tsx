import { useId } from 'react'
import type { Place } from '../../places/domain/schema.ts'
import { MIN_START_PERCENT } from '../application/trip-form.ts'

export function PlaceField({ end, place, onOpen }: { end: 'from' | 'to'; place: Place | null; onOpen: () => void }) {
  const label = end === 'from' ? 'จาก' : 'ไป'
  return (
    <button type="button" onClick={onOpen} className="button-soft flex min-h-15 w-full items-center gap-4 rounded-control bg-ground! py-2 pr-16 pl-4 text-left text-ink!">
      <span aria-hidden className={`size-3.5 shrink-0 rounded-full border-[3px] ${end === 'from' ? 'border-ink' : 'border-plum bg-plum'}`} />
      <span className="min-w-0">
        <span className="block text-note text-muted">{label}</span>
        <span className={`block text-name ${place ? '' : 'text-muted-strong'}`}>{place?.name ?? (end === 'from' ? 'เลือกต้นทาง' : 'เลือกปลายทาง')}</span>
        {place && place.detail !== '' && <span className="block text-note text-muted">{place.detail}</span>}
      </span>
    </button>
  )
}

export function StartPercentSlider({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const id = useId()
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id}>แบตตอนออก</label>
        <span className="text-big font-light">{value}%</span>
      </div>
      <input
        id={id}
        type="range"
        min={MIN_START_PERCENT}
        max={100}
        value={value}
        aria-valuetext={`ออกด้วยแบต ${value} เปอร์เซ็นต์`}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        className="mt-1 h-11 w-full cursor-pointer accent-plum"
      />
    </div>
  )
}

export function RoundTripSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-13 cursor-pointer items-center justify-between gap-3">
      <span>ไป-กลับ</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        aria-checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-control transition-colors duration-120 before:absolute before:top-1 before:left-1 before:size-5 before:rounded-full before:bg-surface before:transition-transform before:duration-120 checked:bg-plum checked:before:translate-x-5"
      />
    </label>
  )
}

type RouteChoiceProps = { options: readonly { label: string; km: number }[]; selected: number; onSelect: (index: number) => void }

export function RouteChoice({ options, selected, onSelect }: RouteChoiceProps) {
  return (
    <fieldset>
      <legend className="mb-2 text-muted">เลือกเส้นทาง</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map(({ label, km }, i) => (
          <label key={label} className="flex min-h-13 cursor-pointer flex-col justify-center rounded-control bg-ground px-4 py-2 has-checked:bg-selected has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
            <input type="radio" name="route" checked={i === selected} onChange={() => onSelect(i)} className="sr-only" />
            <span className={i === selected ? 'font-medium' : ''}>{label}</span>
            <span className="text-note text-muted-strong">{km.toFixed(0)} กม.</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
