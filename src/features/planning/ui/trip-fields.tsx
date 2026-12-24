import { ArrowUp, Car, Circle, Minus, Plus, Undo2, type LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type { Place } from '../../places/domain/schema.ts'
import { MIN_START_PERCENT } from '../application/trip-form.ts'
import { CarTop } from './car-top.tsx'

export function PlaceField({ end, place, onOpen }: { end: 'from' | 'to'; place: Place | null; onOpen: () => void }) {
  const Icon = end === 'from' ? Circle : ArrowUp
  return (
    <button type="button" onClick={onOpen} className="flex min-h-16 w-full items-center gap-3 py-2 pr-16 pl-3 text-left -outline-offset-4">
      <Icon aria-hidden size={32} strokeWidth={end === 'from' ? 5 : 3.5} className={`shrink-0 ${end === 'from' ? 'p-1' : ''}`} />
      <span className="min-w-0">
        <span className="block text-note">{end === 'from' ? 'ออกจาก' : 'ไปที่'}</span>
        <span className="block text-city font-semibold">{place?.name ?? 'แตะเพื่อเลือก'}</span>
        {place && place.detail !== '' && <span className="block text-note">{place.detail}</span>}
      </span>
    </button>
  )
}

/** ตำแหน่งกลางรถบนเลนที่ % นั้น */
const onLane = (percent: number) => `calc(${(percent - MIN_START_PERCENT) / (100 - MIN_START_PERCENT)} * (100% - var(--car)) + var(--car) / 2)`

type SliderProps = { value: number; reserve: number; onChange: (value: number) => void }

export function StartPercentSlider({ value, reserve, onChange }: SliderProps) {
  const id = useId()
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex-[1_1_9rem]">
          <label htmlFor={id} className="text-lead font-semibold">
            ตอนนี้แบตเหลือเท่าไร
          </label>
          <p className="text-muted">ลากรถ หรือกด − และ +</p>
        </div>
        <div className="flex items-center gap-2">
          <Step label="ลด 1%" Icon={Minus} disabled={value <= MIN_START_PERCENT} onClick={() => onChange(value - 1)} />
          <span className="min-w-[2.1em] text-center text-[2.75rem] leading-none font-bold tabular-nums">
            {value}
            <span className="text-title">%</span>
          </span>
          <Step label="เพิ่ม 1%" Icon={Plus} disabled={value >= 100} onClick={() => onChange(value + 1)} />
        </div>
      </div>
      <div className="lane mt-2">
        <span aria-hidden className="hazard absolute inset-y-[7px] left-0 opacity-75" style={{ width: onLane(reserve) }} />
        <span aria-hidden className="absolute top-2 w-(--car) -translate-x-1/2" style={{ left: onLane(value) }}>
          <CarTop className="block w-full" />
        </span>
        <input id={id} type="range" min={MIN_START_PERCENT} max={100} value={value} aria-valuetext={`แบตเหลือ ${value} เปอร์เซ็นต์`} onChange={(e) => onChange(e.target.valueAsNumber)} />
      </div>
    </div>
  )
}

type StepProps = { label: string; Icon: LucideIcon; disabled: boolean; onClick: () => void }

const Step = ({ label, Icon, disabled, onClick }: StepProps) => (
  <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="button-round disabled:opacity-40">
    <Icon aria-hidden size={24} strokeWidth={3} />
  </button>
)

const TILE = 'flex min-h-17 items-center gap-3 rounded-[0.875rem] border-3 px-3 py-2 text-left leading-tight'

export function RoundTripSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={`${TILE} cursor-pointer has-focus-visible:outline-4 has-focus-visible:outline-offset-3 ${checked ? 'border-info bg-info/10' : 'border-ink'}`}>
      <input type="checkbox" role="switch" checked={checked} aria-checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
      <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full border-3 border-surface text-surface outline-2 ${checked ? 'bg-info outline-info' : 'bg-control outline-control'}`}>
        <Undo2 size={22} strokeWidth={3} className="-rotate-90" />
      </span>
      <span>
        <span className="block font-semibold">ไป-กลับ</span>
        <span aria-hidden className="text-note text-muted">
          {checked ? 'เปิดอยู่' : 'ปิดอยู่'}
        </span>
      </span>
    </label>
  )
}

export function CarButton({ name, onOpen }: { name: string | null; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={`${TILE} border-ink`}>
      <Car aria-hidden size={32} className="shrink-0" />
      <span className="min-w-0">
        <span className="block text-note text-muted">รถของคุณ</span>
        <span className="block font-semibold">{name ?? 'เลือกรถ'}</span>
      </span>
    </button>
  )
}

type RouteChoiceProps = { options: readonly { label: string; km: number }[]; selected: number; onSelect: (index: number) => void }

export function RouteChoice({ options, selected, onSelect }: RouteChoiceProps) {
  return (
    <fieldset>
      <legend className="mb-2 text-lead font-semibold">ไปทางไหน</legend>
      <div className="grid grid-cols-2 gap-2.5">
        {options.map(({ label, km }, i) => (
          <label key={label} className="flex min-h-15 cursor-pointer flex-col justify-center rounded-control bg-ground px-3 py-2 leading-snug has-checked:bg-sign has-checked:text-surface has-focus-visible:outline-4 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
            <input type="radio" name="route" checked={i === selected} onChange={() => onSelect(i)} className="sr-only" />
            <span className="font-semibold">{label}</span>
            <span>{km.toFixed(0)} กม.</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
