import { useCallback, useEffect, useState } from 'react'
import type { StoredList } from '../../../shared/browser/stored-list.ts'
import type { SavedPlan } from '../application/saved-plan.ts'

export type SavedPlanStore = StoredList<SavedPlan> & {
  /** ใช้เส้นทางของแผนนี้แทนการถามเน็ต */
  use: (plan: SavedPlan) => void
  /** เก็บหน้าเว็บไว้เปิดตอนไม่มีเน็ต false = ยังเปิดไม่ได้ */
  keepPage: () => Promise<boolean>
}

const newestFirst = (a: SavedPlan, b: SavedPlan) => b.savedAt.localeCompare(a.savedAt)

export type KeepState = 'idle' | 'busy' | 'keep-failed' | 'remove-failed'

export function useSavedPlans({ read, put, remove: removeStored, keepPage }: SavedPlanStore) {
  const [plans, setPlans] = useState<readonly SavedPlan[]>([])
  const [state, setState] = useState<KeepState>('idle')
  /** null = กำลังเก็บหน้าเว็บ */
  const [pageKept, setPageKept] = useState<boolean | null>(null)
  /** ลบไปล่าสุด เลิกทำได้ */
  const [removed, setRemoved] = useState<SavedPlan | null>(null)

  useEffect(() => {
    let left = false
    read().then(
      async (list) => {
        if (left || list.length === 0) return
        setPlans(list.toSorted(newestFirst))
        // มีแผนเก็บอยู่ จึงเก็บหน้าเว็บรุ่นล่าสุดไว้คู่กันทุกครั้งที่เปิด
        const kept = await keepPage()
        if (!left) setPageKept(kept)
      },
      () => undefined,
    )
    return () => {
      left = true
    }
  }, [read, keepPage])

  async function write(work: () => Promise<unknown>, failed: KeepState): Promise<boolean> {
    setState('busy')
    try {
      await work()
      setPlans((await read()).toSorted(newestFirst))
      setState('idle')
      return true
    } catch {
      setState(failed)
      return false
    }
  }
  async function keep(make: () => Promise<SavedPlan>) {
    // เลิกทำหลังจากนี้อาจทำให้เกินจำนวนที่เก็บได้
    setRemoved(null)
    const work = async () => {
      await put(await make())
      setPageKept(await keepPage())
    }
    await write(work, 'keep-failed')
  }
  async function remove(plan: SavedPlan) {
    if (await write(() => removeStored(plan.id), 'remove-failed')) setRemoved(plan)
  }
  async function restore() {
    if (!removed) return
    setRemoved(null)
    await write(() => put(removed), 'keep-failed')
  }
  const forget = useCallback(() => setRemoved(null), [])
  return { plans, state, pageKept, removed, keep, remove, restore, forget }
}
