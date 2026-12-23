import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode, type SubmitEvent } from 'react'
import { Sheet } from '../../../shared/ui/sheet.tsx'
import { CAR_FIELDS, parseCarInput, toCarInput, type CarErrors, type CarField, type CarInput, type CarSettings } from '../application/car-settings.ts'
import type { Vehicle } from '../domain/vehicle.ts'

const DC = ['CCS2', 'CHAdeMO', 'GBT', 'other']
const AC = ['Type2', 'GBT', 'other']
const connectorName = (c: string) => (c === 'other' ? 'หัวอื่น' : c)

const OTHER = 'other'
const EXTRA = ['acConnector', 'batteryKwh', 'maxDcKw', 'maxAcKw'] as const

type Props = { car: CarSettings | null; vehicles: readonly Vehicle[]; onSave: (car: CarSettings) => void; onAbout: () => void; onClose: () => void }

/** ค่ามีผลเมื่อกด "ใช้รถคันนี้" ปิดแผ่น = ไม่บันทึก */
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

  const describe = (field: CarField, hint?: string) => ({ name: field, defaultValue: initial[field], 'aria-invalid': errors[field] !== undefined, 'aria-describedby': errors[field] !== undefined || hint !== undefined ? `${field}-note` : undefined })
  const number = (field: CarField, label: string, hint?: string) => (
    <Row field={field} label={label} hint={hint} error={errors[field]}>
      <input type="text" inputMode="decimal" autoComplete="off" {...describe(field, hint)} className="field mt-1" />
    </Row>
  )
  const connector = (field: CarField, label: string, options: readonly string[], empty: string, hint?: string) => (
    <Row field={field} label={label} hint={hint} error={errors[field]}>
      <select {...describe(field, hint)} className="field mt-1">
        <option value="">{empty}</option>
        {options.map((c) => (
          <option key={c} value={c}>
            {connectorName(c)}
          </option>
        ))}
      </select>
    </Row>
  )
  const extraWrong = EXTRA.some((f) => errors[f] !== undefined)

  return (
    <Sheet title="รถของคุณ" tone="info" onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <fieldset>
          <legend className="sr-only">เลือกรถ</legend>
          {[...vehicles.map((v) => ({ id: v.id, name: v.name })), { id: OTHER, name: 'รถรุ่นอื่น' }].map(({ id, name }) => (
            <label key={id} className="mb-2 flex min-h-14 cursor-pointer items-center gap-3 rounded-control border-3 border-line px-4 py-2 has-checked:border-sign has-checked:bg-sign/10">
              <input
                type="radio"
                name="choice"
                checked={choice === id}
                onChange={() => {
                  setChoice(id)
                  setErrors({})
                }}
                className="size-6 shrink-0 accent-sign"
              />
              {name}
            </label>
          ))}
        </fieldset>
        <div key={choice} className="grid gap-4">
          {!vehicle && (
            <Row field="name" label="ชื่อรถ" error={errors.name}>
              <input type="text" autoComplete="off" {...describe('name')} className="field mt-1" />
            </Row>
          )}
          {connector('dcConnector', 'หัวชาร์จเร็ว (DC)', DC, 'เลือกหัวชาร์จ', 'รถใหม่ในไทยส่วนใหญ่เป็น CCS2')}
          {number('kmPerPercent', 'แบต 1% วิ่งได้กี่กิโลเมตร', 'ไม่แน่ใจให้ใส่น้อยไว้ก่อน ระยะจริงขึ้นกับความเร็ว แอร์ และเส้นทาง')}
          {number('reservePercent', 'อยากให้แบตเหลืออย่างน้อยกี่ %', 'เราจะหาจุดชาร์จก่อนแบตต่ำกว่านี้')}
          {/* ช่องที่ผิดต้องมองเห็นได้เสมอ */}
          <details key={String(extraWrong)} open={extraWrong} className="rounded-control border-3 border-line px-4">
            <summary className="flex min-h-13 cursor-pointer items-center justify-between font-medium">
              ข้อมูลเพิ่มเติม ไม่รู้ข้ามได้
              <ChevronDown aria-hidden size={22} />
            </summary>
            <div className="grid gap-4 pt-1 pb-4">
              {connector('acConnector', 'หัวชาร์จช้า (AC)', AC, 'ไม่ทราบ')}
              {number('batteryKwh', 'ความจุแบต (kWh)')}
              {number('maxDcKw', 'ชาร์จเร็วสูงสุด (kW)')}
              {number('maxAcKw', 'ชาร์จช้าสูงสุด (kW)')}
            </div>
          </details>
        </div>
        <button type="submit" className="button-main">
          ใช้รถคันนี้
        </button>
        <p className="text-center text-note text-muted">ค่ารถเก็บในเครื่องนี้เท่านั้น</p>
        <button type="button" onClick={onAbout} className="button-soft">
          เว็บนี้ทำงานยังไง และข้อมูลมาจากไหน
        </button>
      </form>
    </Sheet>
  )
}

type RowProps = { field: CarField; label: string; hint?: string | undefined; error: string | undefined; children: ReactNode }

function Row({ field, label, hint, error, children }: RowProps) {
  const note = error ?? hint
  return (
    <div>
      <label className="font-medium">
        {label}
        {children}
      </label>
      {note !== undefined && (
        <p id={`${field}-note`} className={`mt-1 text-note ${error === undefined ? 'text-muted' : 'text-danger'}`}>
          {note}
        </p>
      )}
    </div>
  )
}
