import { useCallback, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'
import { readStored, writeStored } from '../../../shared/browser/storage.ts'
import { fromRefs, recordEdit, stopRefsSchema, toRefs, undoEdit, type PlanEdit, type StopRef } from '../application/plan-edit.ts'
import { autoPlan } from '../domain/auto-plan.ts'
import type { Stop, Trip } from '../domain/trip.ts'

const PLAN_KEY = 'plan'
const session = () => window.sessionStorage
const savedSchema = z.strictObject({ signature: z.string(), stops: stopRefsSchema })

/** keep = เก็บลงเครื่องได้ */
type Saved = { signature: string; edit: PlanEdit; keep: boolean }

function readSaved(): Saved | null {
  const saved = readStored(session, PLAN_KEY, savedSchema)
  return saved && { signature: saved.signature, edit: { stops: saved.stops, undo: null }, keep: true }
}

/**
 * จุดแวะที่ผู้ใช้แก้ไว้ ใช้ได้เฉพาะกับ signature เดิม (สถานที่ เส้นทาง แบต และรถ) เปลี่ยนแล้วจัดใหม่ให้เอง
 * ความสูงไม่อยู่ใน signature เพราะมาช้ากว่าแผน และห้ามเปลี่ยนจุดที่ผู้ใช้เลือกเอง
 * keep = false เมื่อ signature มีตำแหน่งจาก GPS ซึ่งห้ามเก็บลงเครื่อง
 */
export function usePlan(trip: Trip | null, signature: string, keep: boolean) {
  const [saved, setSaved] = useState<Saved | null>(readSaved)
  const current = useMemo(() => {
    if (!trip) return null
    const mine = saved?.signature === signature ? saved.edit : null
    const stops = mine && fromRefs(trip, mine.stops)
    if (mine && stops) return { edit: mine, stops, edited: true }
    const auto = autoPlan(trip).stops
    return { edit: { stops: toRefs(auto), undo: null }, stops: auto, edited: false }
  }, [trip, signature, saved])

  useEffect(() => {
    if (saved?.keep) writeStored(session, PLAN_KEY, { signature: saved.signature, stops: saved.edit.stops })
  }, [saved])

  const edit = current?.edit
  const apply = useCallback(
    (stops: readonly Stop[], message: string, tag: string) => {
      if (edit) setSaved({ signature, edit: recordEdit(edit, stops, message, tag), keep })
    },
    [edit, signature, keep],
  )
  /** ใช้จุดแวะของแผนที่เก็บไว้ กับ signature ที่กำลังจะเปลี่ยนไปเป็น */
  const restore = useCallback((next: string, stops: StopRef[]) => setSaved({ signature: next, edit: { stops, undo: null }, keep: true }), [])
  const undo = useCallback(() => {
    if (edit) setSaved({ signature, edit: undoEdit(edit), keep })
  }, [edit, signature, keep])
  const forgetUndo = useCallback(() => setSaved((s) => s && { ...s, edit: { ...s.edit, undo: null } }), [])
  return { stops: current?.stops ?? null, edited: current?.edited ?? false, undoable: edit?.undo ?? null, apply, restore, undo, forgetUndo }
}
