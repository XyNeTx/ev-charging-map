import { useState, type ReactNode, type SubmitEvent } from 'react'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { CAR_FIELDS, parseCarInput, toCarInput, type CarErrors, type CarField, type CarInput, type CarSettings } from '../application/car-settings.ts'
import type { Vehicle } from '../domain/vehicle.ts'

const DC = ['CCS2', 'CHAdeMO', 'GBT', 'other']
const AC = ['Type2', 'GBT', 'other']
const connectorName = (c: string) => (c === 'other' ? 'หัวอื่น' : c)

const OTHER = 'other'

type Props = { car: CarSettings | null; vehicles: readonly Vehicle[]; onSave: (car: CarSettings) => void; onAbout: () => void; onClose: () => void }

/** ค่ามีผลเมื่อกด "ใช้ค่านี้" ปิดแผ่น = ไม่บันทึก */
export function CarSheet({ car, vehicles, onSave, onAbout, onClose }: Props) {
  const [choice, setChoice] = useState(car ? (car.id ?? OTHER) : (vehicles[0]?.id ?? OTHER))
  const [errors, setErrors] = useState<CarErrors>({})
  const vehicle = vehicles.find((v) => v.id === choice)
  // ค่าที่ผู้ใช้เคยแก้มาก่อนค่าตั้งต้นของรุ่นนั้น
  const initial = toCarInput(car && (car.id ?? OTHER) === choice ? car : (vehicle ?? {}))

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const input: CarInput = { ...initial }
    for (const f of CAR_FIELDS) {
      const value = data.get(f)
      if (typeof value === 'string') input[f] = value
    }
    const result = parseCarInput(vehicle?.id ?? null, input)
    if (result.ok) {
      onSave(result.car)
      return
    }
    setErrors(result.errors)
    const wrong = CAR_FIELDS.find((f) => result.errors[f])
    if (wrong) e.currentTarget.querySelector<HTMLElement>(`[name="${wrong}"]`)?.focus()
  }

  const describe = (field: CarField) => ({ name: field, defaultValue: initial[field], 'aria-invalid': errors[field] !== undefined, 'aria-describedby': errors[field] === undefined ? undefined : `${field}-error` })
  const number = (field: CarField, label: string) => (
    <Row field={field} label={label} error={errors[field]}>
      <input type="text" inputMode="decimal" autoComplete="off" {...describe(field)} className={CONTROL} />
    </Row>
  )
  const connector = (field: CarField, label: string, options: readonly string[], empty: string) => (
    <Row field={field} label={label} error={errors[field]}>
      <select {...describe(field)} className={CONTROL}>
        <option value="">{empty}</option>
        {options.map((c) => (
          <option key={c} value={c}>
            {connectorName(c)}
          </option>
        ))}
      </select>
    </Row>
  )

  return (
    <Sheet title="รถของฉัน" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <fieldset>
          <legend className="sr-only">เลือกรถ</legend>
          {[...vehicles.map((v) => ({ id: v.id, name: v.name })), { id: OTHER, name: 'รถคันอื่น' }].map(({ id, name }) => (
            <label key={id} className="mb-2 flex min-h-13 cursor-pointer items-center gap-3 rounded-control bg-ground px-4 py-2 has-checked:bg-selected">
              <input
                type="radio"
                name="choice"
                checked={choice === id}
                onChange={() => {
                  setChoice(id)
                  setErrors({})
                }}
                className="size-5 shrink-0 accent-plum"
              />
              {name}
            </label>
          ))}
        </fieldset>
        <div key={choice} className="mt-4 grid gap-4">
          {!vehicle && (
            <Row field="name" label="ชื่อรถ" error={errors.name}>
              <input type="text" autoComplete="off" {...describe('name')} className={CONTROL} />
            </Row>
          )}
          {connector('dcConnector', 'หัวชาร์จ DC', DC, 'เลือกหัวชาร์จ')}
          {number('kmPerPercent', 'แบต 1% วิ่งได้ (กม.)')}
          {number('reservePercent', 'แบตสำรอง (%)')}
          <h3 className="mt-2 text-muted">ไม่รู้ให้เว้นว่าง</h3>
          {connector('acConnector', 'หัวชาร์จ AC', AC, 'ไม่ทราบ')}
          {number('batteryKwh', 'ความจุแบต (kWh)')}
          {number('maxDcKw', 'ชาร์จ DC สูงสุด (kW)')}
          {number('maxAcKw', 'ชาร์จ AC สูงสุด (kW)')}
        </div>
        <p className="mt-4 text-note text-muted">ค่ารถเก็บในเครื่องนี้เท่านั้น ระยะจริงขึ้นกับความเร็ว แอร์ และเส้นทาง</p>
        <button type="submit" className="button-main mt-4 min-h-13 w-full rounded-control px-4 text-name">
          ใช้ค่านี้
        </button>
        <button type="button" onClick={onAbout} className="mt-3 min-h-11 w-full text-plum underline underline-offset-4">
          เกี่ยวกับเว็บนี้และที่มาของข้อมูล
        </button>
      </form>
    </Sheet>
  )
}

const CONTROL = 'mt-1 block min-h-13 w-full rounded-control border border-control bg-surface px-4 text-name aria-invalid:border-danger'

function Row({ field, label, error, children }: { field: CarField; label: string; error: string | undefined; children: ReactNode }) {
  return (
    <div>
      <label>
        {label}
        {children}
      </label>
      {error !== undefined && (
        <p id={`${field}-error`} className="mt-1 text-note text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
