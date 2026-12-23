import { ArrowRight, ChevronDown, ChevronLeft, List, Map as MapIcon, Plus, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Caution } from '../../../shared/ui/caution.tsx'
import { Hanging } from '../../../shared/ui/hanging.tsx'
import { useReducedMotion } from '../../../shared/ui/use-media.ts'
import { canUse } from '../../stations/domain/usable.ts'
import { shortName, usableHeads } from '../../stations/ui/labels.ts'
import type { Answer, Segment } from '../application/plan-view.ts'
import type { OnRoute } from '../domain/along.ts'
import { shownPercent } from '../domain/battery.ts'
import type { Evaluation, Trip } from '../domain/trip.ts'
import { CarTop } from './car-top.tsx'
import { percentText, pointWarnings, whereText } from './point-text.ts'
import { Credits, type AnswerText } from './trip-answer.tsx'

const SPEAK_AFTER_MS = 500

type Props = {
  trip: Trip
  answer: Answer
  text: AnswerText
  title: string
  /** ชื่อต้นทาง ปลายทาง และที่สุดท้ายของทริป */
  names: { from: string; to: string; end: string }
  evaluation: Evaluation
  segments: readonly Segment[]
  /** ช่วงที่กางอยู่ เปิดได้ครั้งละช่วง */
  expanded: number | null
  onExpand: (index: number | null) => void
  /** จุดแวะที่เพิ่งเลือก แผนจะเลื่อนไปหา */
  chosen: number | null
  notices: ReactNode
  /** มีอีกเส้นทางให้เลือก */
  otherRoute: boolean
  /** null = ไม่มีปุ่มสลับ เพราะเห็นแผนที่อยู่แล้วหรือแผนที่เปิดไม่ได้ */
  view: { map: boolean; onMap: () => void; onList: () => void } | null
  onBack: () => void
  onReplan: () => void
  onChange: (index: number) => void
  onOpen: (point: OnRoute) => void
  onAdd: (point: OnRoute) => void
}

export function PlanScreen({ trip, answer, text, title, names, evaluation, segments, expanded, onExpand, chosen, notices, otherRoute, view, onBack, onReplan, onChange, onOpen, onAdd }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const road = useRef<HTMLOListElement>(null)
  const reduced = useReducedMotion()
  const [spoken, setSpoken] = useState('')
  const sentence = `${text.title} ${text.note}`
  useEffect(() => heading.current?.focus(), [])
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(sentence), SPEAK_AFTER_MS)
    return () => clearTimeout(timer)
  }, [sentence])
  const chosenKey = chosen === null ? undefined : evaluation.stops[chosen]?.point.station.key
  useEffect(() => {
    if (chosenKey !== undefined) road.current?.querySelector(`[data-stop="${chosen}"]`)?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
  }, [chosen, chosenKey, reduced])

  const reachesEnd = evaluation.end.status !== 'unreachable'
  return (
    <main className={`flex flex-col ${view?.map ? '' : 'min-h-full'}`}>
      <div className="sticky top-0 z-3 bg-sky pb-3 shadow-md [@media(max-height:30rem)]:static">
        <div aria-hidden className="gantry" />
        <div className="mx-auto max-w-[37.5rem]">
          <Hanging swing={sentence} className={`flex items-center gap-3 p-2.5 ${text.tone === 'danger' ? '[--board:var(--color-danger)]' : ''}`}>
            <button type="button" onClick={onBack} aria-label="กลับไปแก้ทริป" className="button-round">
              <ChevronLeft aria-hidden size={26} />
            </button>
            <div className="min-w-0 flex-1 leading-snug">
              <h1 ref={heading} tabIndex={-1} className="text-[1.6875rem] leading-tight font-semibold outline-none">
                {text.title}
              </h1>
              <p>{text.note}</p>
            </div>
          </Hanging>
          {view && (
            <div className="mx-4 mt-3 grid grid-cols-2 rounded-control bg-surface p-1">
              {[
                { label: 'จุดแวะ', Icon: List, on: !view.map, go: view.onList },
                { label: 'แผนที่', Icon: MapIcon, on: view.map, go: view.onMap },
              ].map(({ label, Icon, on, go }) => (
                <button key={label} type="button" aria-pressed={on} onClick={on ? undefined : go} className={`flex min-h-11 items-center justify-center gap-2 rounded-[0.6rem] font-medium ${on ? 'bg-ink text-surface' : ''}`}>
                  <Icon aria-hidden size={20} />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <output className="sr-only">{spoken}</output>

      <div hidden={view?.map === true} className="flex flex-1 flex-col bg-grass">
        <ol ref={road} aria-label="แผนการเดินทาง" className="roadside mx-auto grid w-full max-w-[37.5rem] flex-1 content-start gap-5 pt-5 pr-4 pb-28">
          {/* รถอยู่กับที่บนจอ เลื่อนแผน = ขับไปตามถนน */}
          <li role="presentation" className="pointer-events-none sticky top-[45%] z-2 -mb-5 h-0">
            <CarTop className="absolute top-0 -left-[84px] w-[76px] rotate-90" />
          </li>
          <li className="grid gap-3">
            {notices}
            {(answer.kind === 'low' || answer.kind === 'empty') && (
              <button type="button" onClick={onReplan} className="button-main mb-1.5">
                จัดจุดแวะให้ใหม่
              </button>
            )}
            {answer.kind === 'stuck' && <Caution>{`ลองออกด้วยแบตมากกว่านี้${otherRoute ? ' หรือกลับไปเลือกอีกเส้นทาง' : ''}`}</Caution>}
            <div className="rounded-control border-3 border-ink bg-surface px-4 py-2">
              <p className="font-semibold">{`ออกจาก${names.from} แบต ${shownPercent(trip.startPercent)}%`}</p>
              <p className="text-note text-muted">{title}</p>
            </div>
          </li>
          {segments.flatMap((segment, i) => {
            const stop = evaluation.stops[i]
            const rows = [
              <li key={`leg-${i}`}>
                <LegRow trip={trip} segment={segment} turnName={names.to} open={expanded === i} onToggle={() => onExpand(expanded === i ? null : i)} onOpen={onOpen} onAdd={onAdd} />
              </li>,
            ]
            if (stop) {
              rows.push(
                <li key={`stop-${i}`} data-stop={i} className="relative">
                  <Arm />
                  <StopCard trip={trip} number={i + 1} stop={stop} onOpen={() => onOpen(stop.point)} onChange={() => onChange(i)} />
                </li>,
              )
            }
            return rows
          })}
          <li className="relative">
            <Arm />
            <div className={`sign px-4 py-3 ${reachesEnd ? '' : '[--board:var(--color-danger)]'}`}>
              <h2 className="text-title font-semibold">{names.end}</h2>
              <p>{reachesEnd ? `ถึงแล้วแบตเหลือ ${percentText(evaluation.end.arrive)}` : 'แบตไม่พอถึงที่นี่'}</p>
            </div>
          </li>
          <li className="rounded-control bg-surface px-3 py-2">
            <Credits battery />
          </li>
        </ol>
      </div>
    </main>
  )
}

/** แขนยึดป้ายกับถนน */
const Arm = () => <span aria-hidden className="absolute top-12 -left-[18px] h-2 w-6 rounded-sm bg-[#9fa5ab]" />

type StopCardProps = { trip: Trip; number: number; stop: Evaluation['stops'][number]; onOpen: () => void; onChange: () => void }

function StopCard({ trip, number, stop: { point, arrive, chargeTo, status }, onOpen, onChange }: StopCardProps) {
  const { station } = point
  const warnings = [...(status === 'low' ? [`มาถึงแบตเหลือน้อยกว่า ${trip.reservePercent}%`] : []), ...pointWarnings(point, trip)]
  return (
    <div className={`sign px-3.5 py-3 ${status === 'unreachable' ? '[--board:var(--color-danger)]' : station.verified ? '' : '[--board:var(--color-unsure)]'}`}>
      <h2 className="flex items-start gap-2.5 text-title font-semibold">
        <span className="sr-only">จุดแวะที่</span>
        <span className="grid size-[1.9rem] shrink-0 place-items-center rounded-full bg-surface text-base font-bold text-ink">{number}</span>
        <span className="min-w-0 flex-1">{shortName(station)}</span>
      </h2>
      <p>{whereText(point, trip)}</p>
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-1.5 text-center text-note">
        <p>
          มาถึงแบตเหลือ <Flap low={status !== 'ok'}>{percentText(arrive)}</Flap>
        </p>
        <ArrowRight aria-hidden size={22} className="mb-3" />
        <p>
          ชาร์จให้ถึง <Flap>{chargeTo === null ? '–' : `${shownPercent(chargeTo)}%`}</Flap>
        </p>
      </div>
      {warnings.length > 0 && (
        <ul className="mt-2.5 rounded-lg bg-caution px-3 py-1.5 font-medium text-ink">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onChange} aria-label={`เปลี่ยนจุดแวะที่ ${number}`} className="button-soft flex-1">
          เปลี่ยนจุด
        </button>
        <button type="button" onClick={onOpen} aria-label={`รายละเอียดจุดแวะที่ ${number}`} className="button-soft flex-1">
          รายละเอียด
        </button>
      </div>
    </div>
  )
}

/** ตัวเลขพลิกเมื่อค่าเปลี่ยน */
const Flap = ({ low = false, children }: { low?: boolean; children: string }) => (
  <span key={children} className={`flap mt-0.5 ${low ? 'text-caution' : ''} ${children.length > 4 ? 'text-xl' : ''}`}>
    {children}
  </span>
)

type LegRowProps = { trip: Trip; segment: Segment; turnName: string; open: boolean; onToggle: () => void; onOpen: (point: OnRoute) => void; onAdd: (point: OnRoute) => void }

function LegRow({ trip, segment, turnName, open, onToggle, onOpen, onAdd }: LegRowProps) {
  const usable = segment.points.filter((p) => canUse(p.point.station, trip.dcConnector))
  const others = segment.points.length - usable.length
  return (
    <div className="grid gap-3">
      {segment.turn && (
        <p className="flex items-center gap-3 rounded-[0.875rem] border-3 border-surface bg-info px-4 py-2.5 font-medium text-surface">
          <Undo2 aria-hidden size={28} strokeWidth={3} className="shrink-0 -rotate-90" />
          {segment.turn.arrive !== null && segment.turn.arrive > 0 ? `ถึง${turnName} แบตเหลือ ${percentText(segment.turn.arrive)} แล้วกลับ` : `แบตไม่พอถึง${turnName}`}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <p className="milestone">
          ขับ <span className="block text-[1.625rem] font-bold">{segment.driveKm.toFixed(0)}</span> กม.
        </p>
        {segment.points.length > 0 && (
          <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-12 max-w-fit min-w-0 flex-[1_1_8rem] items-center gap-2 rounded-control bg-surface px-3 py-2 text-left leading-tight font-medium">
            {open ? 'ซ่อนจุดอื่น' : `จุดอื่นระหว่างทาง ${usable.length} จุด`}
            <ChevronDown aria-hidden size={20} className={`shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {open && segment.points.length > 0 && (
        <ul className="expand divide-y divide-line rounded-sign bg-surface px-3 py-1">
          {usable.map(({ point, arrive }) => (
            <li key={`${point.station.key} ${point.leg}`}>
              <StationRow trip={trip} point={point} arrive={arrive} onOpen={onOpen} onAdd={onAdd} />
            </li>
          ))}
          {others > 0 && <li className="py-3 text-note text-muted">{`อีก ${others} จุดใช้กับรถคันนี้ไม่ได้ ปิดอยู่ ไม่เปิดให้คนทั่วไป หรือไม่รู้ชนิดหัวชาร์จ`}</li>}
        </ul>
      )}
      {segment.gaps.map((g) => (
        <Caution key={g.fromKm}>
          <strong className="font-semibold">{`ช่วง ${g.driveKm.toFixed(0)} กม. นี้เราไม่พบจุดชาร์จ`}</strong> อาจมีจุดที่เรายังไม่รู้
        </Caution>
      ))}
    </div>
  )
}

type StationRowProps = { trip: Trip; point: OnRoute; arrive: number | null; onOpen: (point: OnRoute) => void; onAdd: (point: OnRoute) => void }

function StationRow({ trip, point, arrive, onOpen, onAdd }: StationRowProps) {
  const name = shortName(point.station)
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 py-3">
      <button type="button" onClick={() => onOpen(point)} className="min-w-0 flex-[1_1_8rem] text-left">
        <PointSummary trip={trip} point={point} />
      </button>
      <ArriveNumber trip={trip} arrive={arrive} />
      {arrive !== null && arrive > 0 && (
        <button type="button" onClick={() => onAdd(point)} aria-label={`แวะ ${name}`} className="button-round border-sign bg-sign text-surface">
          <Plus aria-hidden size={24} strokeWidth={3} />
        </button>
      )}
    </div>
  )
}

/** ชื่อ หัวชาร์จ และคำเตือนของจุดในรายการ */
export function PointSummary({ trip, point, children }: { trip: Trip; point: OnRoute; children?: ReactNode }) {
  return (
    <>
      <span className="block leading-snug font-medium">{shortName(point.station)}</span>
      {children}
      <span className="block text-note text-muted">{`${whereText(point, trip)} ${usableHeads(point.station, trip.dcConnector)}`}</span>
      {pointWarnings(point, trip).map((w) => (
        <span key={w} className="block text-note text-unsure">
          {w}
        </span>
      ))}
    </>
  )
}

export function ArriveNumber({ trip, arrive }: { trip: Trip; arrive: number | null }) {
  const low = arrive === null || arrive < trip.reservePercent
  return (
    <span className="shrink-0 text-right text-note leading-tight">
      ถึงเหลือ <span className={`block font-semibold ${arrive !== null && arrive > 0 ? 'text-2xl' : 'text-base'} ${low ? 'text-danger' : ''}`}>{percentText(arrive)}</span>
    </span>
  )
}
