import { ArrowUp, Car, Circle, Minus, Plus, Undo2, type LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type { Place } from '../../places/domain/schema.ts'
import { MIN_START_PERCENT } from '../application/trip-form.ts'
import { CarTop } from './car-top.tsx'

export function PlaceField({ end, place, onOpen }: { end: 'from' | 'to'; place: Place | null; onOpen: () => void }) {
  const Icon = end === 'from' ? Circle : ArrowUp
  return (
    <button type="button" onClick={onOpen} className="flex min-h-12 w-full items-center gap-3 py-1.5 pr-16 pl-3 text-left -outline-offset-4">
      <Icon aria-hidden size={20} strokeWidth={end === 'from' ? 5 : 3.5} className={`shrink-0 ${end === 'from' ? 'p-0.5' : ''}`} />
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
        <div className="flex-[1_1_8rem]">
          <label htmlFor={id} className="text-lead font-semibold">
            ตอนนี้แบตเหลือเท่าไร
          </label>
        </div>
        <div className="flex items-center gap-2">
          <Step label="ลด 1%" Icon={Minus} disabled={value <= MIN_START_PERCENT} onClick={() => onChange(value - 1)} />
          <span className="min-w-[2.1em] text-center text-[1.625rem] leading-none font-bold tabular-nums">
            {value}
            <span className="text-lead">%</span>
          </span>
          <Step label="เพิ่ม 1%" Icon={Plus} disabled={value >= 100} onClick={() => onChange(value + 1)} />
        </div>
      </div>
      <div className="lane mt-2">
        <span aria-hidden className="hazard absolute inset-y-[7px] left-0 opacity-75" style={{ width: onLane(reserve) }} />
        <span aria-hidden className="absolute top-1.5 w-(--car) -translate-x-1/2" style={{ left: onLane(value) }}>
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
    <Icon aria-hidden size={20} strokeWidth={3} />
  </button>
)

const TILE = 'flex min-h-11 items-center gap-2.5 rounded-[0.875rem] border-[1.5px] px-3 py-1.5 text-left leading-tight'

export function RoundTripSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={`${TILE} cursor-pointer has-focus-visible:outline-4 has-focus-visible:outline-offset-3 ${checked ? 'border-info bg-info/10' : 'border-ink'}`}>
      <input type="checkbox" role="switch" checked={checked} aria-checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
      <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full text-surface transition-colors ${checked ? 'bg-info' : 'bg-control'}`}>
        <Undo2 size={14} strokeWidth={3} className="-rotate-90" />
      </span>
      <span className="min-w-0 flex-1 font-semibold">ไป-กลับ</span>
      <span aria-hidden className={`w-9 shrink-0 rounded-full p-0.5 transition-colors ${checked ? 'bg-info' : 'bg-control'}`}>
        <span className={`block size-4 rounded-full bg-surface transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </span>
    </label>
  )
}

export function CarButton({ name, onOpen }: { name: string | null; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={`${TILE} border-ink`}>
      <Car aria-hidden size={20} className="shrink-0" />
      <span className="min-w-0">
        <span className="sr-only">รถของคุณ </span>
        <span className="block font-semibold">{name ?? 'เลือกรถ'}</span>
      </span>
    </button>
  )
}
