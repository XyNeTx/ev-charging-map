import { ArrowRight, ChevronLeft, ChevronRight, List, LocateFixed, Map as MapIcon, Undo2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Caution } from '../../../shared/ui/caution.tsx'
import { Hanging } from '../../../shared/ui/hanging.tsx'
import { useReducedMotion } from '../../../shared/ui/use-media.ts'
import { canAdd, isConfirmed } from '../../stations/domain/usable.ts'
import { shortName, waitText } from '../../stations/ui/labels.ts'
import { PowerLine } from '../../stations/ui/station-facts.tsx'
import type { Answer, Segment } from '../application/plan-view.ts'
import type { OnRoute } from '../domain/along.ts'
import { shownPercent } from '../domain/battery.ts'
import type { Evaluation, Trip } from '../domain/trip.ts'
import { driveTo, DriveScene } from './drive-scene.tsx'
import { gapText, percentText, pointWarnings, whereText } from './point-text.ts'
import { answerBoard, AnswerMark, Credits, type AnswerText } from './trip-answer.tsx'

const SPEAK_AFTER_MS = 500
/** ปัดเลยจุดพอดีไม่เกินนี้ ถือว่าจอดแล้ว */
const PARKED = 0.06

type Props = {
  trip: Trip
  answer: Answer
  text: AnswerText
  title: string
  /** ชื่อต้นทาง ปลายทาง และที่สุดท้ายของทริป */
  names: { from: string; to: string; end: string }
  evaluation: Evaluation
  segments: readonly Segment[]
  /** การ์ดที่ดูอยู่ 0 = ต้นทาง แล้วตามด้วยจุดแวะ สุดท้าย = ปลายทาง */
  card: number
  onCard: (card: number) => void
  /** จุดแวะที่เพิ่งเลือก แผนจะขับไปหา */
  chosen: number | null
  notices: ReactNode
  /** ข้อความรองใต้การ์ดแรก */
  footnote: ReactNode
  /** ไต่รวมทั้งทริป null = คิดบนทางราบ */
  climbM: number | null
  /** มีอีกเส้นทางให้เลือก */
  otherRoute: boolean
  /** null = ไม่มีปุ่มสลับ เพราะเห็นแผนที่อยู่แล้วหรือแผนที่เปิดไม่ได้ */
  view: { map: boolean; onMap: () => void; onList: () => void } | null
  onBack: () => void
  onReplan: () => void
  /** จัดแผนใหม่จากตำแหน่งตอนนี้ */
  onReplanHere: () => void
  onChange: (index: number) => void
  onOpen: (point: OnRoute) => void
  /** ดูจุดอื่นในช่วงก่อนถึงการ์ดนั้น */
  onOthers: (segment: number) => void
}

/** ระยะระหว่างต้นการ์ดสองใบที่ติดกัน */
function stepOf(reel: HTMLElement): number {
  const [first, second] = reel.children
  return first instanceof HTMLElement && second instanceof HTMLElement ? second.offsetLeft - first.offsetLeft : 0
}

export function PlanScreen({ trip, answer, text, title, names, evaluation, segments, card, onCard, chosen, notices, footnote, climbM, otherRoute, view, onBack, onReplan, onReplanHere, onChange, onOpen, onOthers }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const reel = useRef<HTMLOListElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const [spoken, setSpoken] = useState('')
  const sentence = [text.title, text.why, text.note].filter((t) => t !== null).join(' ')
  useEffect(() => heading.current?.focus(), [])
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(sentence), SPEAK_AFTER_MS)
    return () => clearTimeout(timer)
  }, [sentence])

  const { stops, end } = evaluation
  const last = stops.length + 1
  function goTo(next: number, smooth = !reduced) {
    const list = reel.current
    list?.scrollTo({ left: next * stepOf(list), behavior: smooth ? 'smooth' : 'instant' })
  }
  function onScroll() {
    const list = reel.current
    const step = list ? stepOf(list) : 0
    if (!list || step === 0) return
    const at = Math.min(last, Math.max(0, list.scrollLeft / step))
    const nearest = Math.round(at)
    // ปิด animation ไว้ วิวเปลี่ยนเมื่อถึงการ์ดเท่านั้น
    driveTo(scene.current, reduced ? nearest : at, Math.abs(at - nearest) < PARKED && nearest > 0 && nearest < last)
    if (nearest !== card) onCard(nearest)
  }

  const listHidden = view?.map === true
  const resume = useRef(card)
  useEffect(() => {
    resume.current = card
  }, [card])
  useLayoutEffect(() => {
    // กลับจากแผนที่ browser อาจลืมตำแหน่งที่ปัดไว้
    if (listHidden) return
    const list = reel.current
    if (list) list.scrollLeft = resume.current * stepOf(list)
  }, [listHidden])

  useEffect(() => {
    // จำนวนจุดแวะเปลี่ยนโดยไม่ได้ปัด การ์ดที่ดูอยู่อาจกลายเป็นปลายทาง
    const at = Math.min(resume.current, last)
    driveTo(scene.current, at, at > 0 && at < last)
  }, [last])

  const chosenKey = chosen === null ? undefined : stops[chosen]?.point.station.key
  useEffect(() => {
    const list = reel.current
    if (chosen !== null && chosenKey !== undefined && list) list.scrollTo({ left: (chosen + 1) * stepOf(list), behavior: reduced ? 'instant' : 'smooth' })
  }, [chosen, chosenKey, reduced])

  const reachesEnd = end.status !== 'unreachable'
  const replan = answer.kind === 'low' || answer.kind === 'empty'
  const first = answer.kind === 'charge-first' ? answer.first : null
  const kms = [0, ...stops.map((s) => s.point.km), trip.totalKm]
  const leg = (i: number) => {
    const segment = segments[i]
    return segment && <LegInfo trip={trip} segment={segment} turnName={names.to} onOthers={() => onOthers(i)} />
  }
  /** อยู่ใต้ทุกการ์ด เพราะการ์ดสูงไม่เท่ากัน วางไว้ที่เดียวท้ายหน้าจะไกลมือ */
  const replanHere = (
    <button type="button" onClick={onReplanHere} className="button-soft justify-self-center">
      <LocateFixed aria-hidden size={20} className="shrink-0" />
      วางแผนใหม่จากตรงนี้
    </button>
  )
  return (
    <main className={`flex flex-col ${listHidden ? '' : 'min-h-full'}`}>
      <div className="sticky top-0 z-3 bg-sky pb-1 [@media(max-height:30rem)]:static">
        <div aria-hidden className="gantry" />
        <div className="mx-auto max-w-[37.5rem] low:grid low:grid-cols-[minmax(0,1fr)_minmax(0,15rem)] low:items-end">
          <Hanging swing={sentence} className={`flex items-center gap-2.5 px-2.5 py-1.5 ${answerBoard(text.tone)}`}>
            <button type="button" onClick={onBack} aria-label="กลับไปแก้ทริป" className="button-round">
              <ChevronLeft aria-hidden size={20} />
            </button>
            <AnswerMark tone={text.tone} />
            <div className="min-w-0 flex-1 leading-snug">
              <h1 ref={heading} tabIndex={-1} className="text-title font-semibold outline-none">
                {text.title}
              </h1>
              <p>{text.note}</p>
            </div>
          </Hanging>
          {view && (
            <div className="mx-4 mt-2.5 grid low:ml-0 grid-cols-2 rounded-control bg-surface p-0.5">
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
          {!listHidden && <Strip kms={kms} stops={stops} names={names} card={card} onPick={goTo} />}
        </div>
      </div>
      <output className="sr-only">{spoken}</output>

      <div hidden={listHidden} className={listHidden ? '' : 'flex flex-1 flex-col bg-grass'}>
        <div className="relative flex min-h-22 flex-1 flex-col">
          <DriveScene ref={scene} stops={stops.map(({ point }) => ({ key: `${point.station.key} ${point.leg}`, verified: isConfirmed(point.station) }))} />
          <button type="button" aria-label="การ์ดก่อนหน้า" disabled={card === 0} onClick={() => goTo(card - 1)} className="button-round absolute bottom-3.5 left-3 bg-surface disabled:opacity-40">
            <ChevronLeft aria-hidden size={20} />
          </button>
          <button type="button" aria-label="การ์ดถัดไป" disabled={card >= last} onClick={() => goTo(card + 1)} className="button-round absolute right-3 bottom-3.5 bg-surface disabled:opacity-40">
            <ChevronRight aria-hidden size={20} />
          </button>
        </div>
        <ol ref={reel} onScroll={onScroll} aria-label="แผนการเดินทาง" className="reel mx-auto w-full max-w-[37.5rem]">
          <li className="grid gap-3">
            {notices}
            {answer.kind === 'stuck' && <Caution>{`ลองออกด้วยแบตมากกว่านี้${otherRoute ? ' หรือกลับไปเลือกอีกเส้นทาง' : ''}`}</Caution>}
            <div className="sign px-3.5 py-3">
              <h2 className="text-title font-semibold">{`ออกจาก${names.from} แบต ${shownPercent(trip.startPercent)}%`}</h2>
              <p>{title}</p>
              {text.why !== null && <p>{text.why}</p>}
              {stops.length > 0 && (
                <ul className="mt-2">
                  {stops.map(({ point, arrive, status }, i) => (
                    <li key={`${point.station.key} ${point.leg}`} className="border-t-2 border-surface/50">
                      <button type="button" onClick={() => goTo(i + 1)} className="flex min-h-11 w-full flex-wrap items-center gap-x-2.5 py-1.5 text-left leading-tight">
                        <Badge>{i + 1}</Badge>
                        <span className="min-w-0 flex-[1_1_7rem]">
                          <span className="block font-medium">{shortName(point.station)}</span>
                          <PowerLine station={point.station} connector={trip.dcConnector} />
                          <span className="block text-note">{`กม. ${point.km.toFixed(0)}`}</span>
                        </span>
                        <span className="text-note">
                          ถึงเหลือ <span className={`text-lead font-semibold ${status === 'ok' ? '' : 'text-caution'}`}>{percentText(arrive)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" onClick={replan ? onReplan : first ? () => onOpen(first.point) : () => goTo(1)} className="button-main mt-3 mb-1.5">
                {replan ? 'จัดจุดแวะให้ใหม่' : first ? 'ดูจุดชาร์จที่ใกล้สุด' : 'ออกเดินทาง'}
                {!replan && !first && <ArrowRight aria-hidden size={20} strokeWidth={3} />}
              </button>
            </div>
            {footnote}
            {replanHere}
          </li>
          {stops.map((stop, i) => (
            <li key={`stop-${i}`} className="grid gap-3">
              <StopCard trip={trip} number={i + 1} stop={stop} km={segments[i]?.driveKm ?? 0} onOpen={() => onOpen(stop.point)} onChange={() => onChange(i)}>
                {leg(i)}
              </StopCard>
              {replanHere}
            </li>
          ))}
          <li className="grid gap-3">
            <div className={`sign px-3.5 py-3 ${reachesEnd ? '' : '[--board:var(--color-danger)]'}`}>
              <div className="flex flex-wrap items-center gap-3">
                <Milestone km={segments[last - 1]?.driveKm ?? 0} />
                <h2 className="min-w-0 flex-[1_1_8rem] text-title font-semibold">{reachesEnd ? `ถึง${names.end}` : `แบตไม่พอถึง${names.end}`}</h2>
              </div>
              <p className="mt-3 text-center text-note">
                แบตเหลือ <Flap low={end.status !== 'ok'}>{percentText(end.arrive)}</Flap>
              </p>
              {leg(last - 1)}
            </div>
            <div className="rounded-control bg-surface px-3 py-2">
              <Credits battery climbM={climbM} />
            </div>
            {replanHere}
          </li>
        </ol>
      </div>
    </main>
  )
}

type StripProps = { kms: readonly number[]; stops: Evaluation['stops']; names: Props['names']; card: number; onPick: (card: number) => void }

/** เส้นทางย่อ เห็นทั้งทริป ระยะห่างตาม กม. จุดเยอะเลื่อนข้างได้ */
function Strip({ kms, stops, names, card, onPick }: StripProps) {
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const button = nav.current?.querySelector<HTMLElement>(`[data-card="${card}"]`)
    if (button && nav.current) nav.current.scrollLeft = button.offsetLeft - nav.current.clientWidth / 2
  }, [card])
  return (
    <nav ref={nav} aria-label="ทุกจุดในแผน" className="relative mx-2 flex low:col-span-2 items-center overflow-x-auto py-1.5 motion-safe:scroll-smooth [scrollbar-width:none]">
      {kms.map((km, i) => {
        const stop = stops[i - 1]
        const name = stop ? `จุดแวะที่ ${i} ${shortName(stop.point.station)}` : i === 0 ? `ต้นทาง ${names.from}` : `ปลายทาง ${names.end}`
        const color = !stop ? 'size-4.5 rounded-full border-ink bg-surface' : `h-7 min-w-7 rounded-lg border-surface px-1 text-surface ${isConfirmed(stop.point.station) ? 'bg-sign' : 'border-dashed bg-unsure'}`
        return [
          i > 0 && <span key={`line-${i}`} aria-hidden style={{ flexGrow: Math.max(1, km - (kms[i - 1] ?? 0)) }} className={`-mx-2 h-1.5 min-w-3 basis-0 transition-colors ${i <= card ? 'bg-caution' : 'bg-surface'}`} />,
          <button key={`card-${i}`} data-card={i} type="button" aria-label={name} aria-current={i === card ? 'step' : undefined} onClick={() => onPick(i)} className="relative grid size-11 shrink-0 place-items-center outline-offset-0!">
            <span className={`grid place-items-center border-2 transition-shadow text-[min(0.875rem,18px)] leading-none font-bold ${color} ${i === card ? 'ring-4 ring-ink' : ''}`}>{stop && i}</span>
          </button>,
        ]
      })}
    </nav>
  )
}

const Badge = ({ children }: { children: number }) => <span className="grid size-5.5 shrink-0 place-items-center rounded-full bg-surface text-note font-bold text-ink">{children}</span>

const Milestone = ({ km }: { km: number }) => (
  <p className="milestone text-ink">
    ขับ <span className="block text-[1.125rem] font-bold">{km.toFixed(0)}</span> กม.
  </p>
)

type StopCardProps = { trip: Trip; number: number; stop: Evaluation['stops'][number]; km: number; onOpen: () => void; onChange: () => void; children: ReactNode }

function StopCard({ trip, number, stop: { point, arrive, chargeTo, status }, km, onOpen, onChange, children }: StopCardProps) {
  const { station } = point
  const wait = waitText(station)
  const warnings = [...(status === 'low' ? [`${arrive !== null && arrive >= trip.reservePercent ? 'ระหว่างทางบนเขา' : 'มาถึง'}แบตเหลือน้อยกว่า ${trip.reservePercent}%`] : []), ...pointWarnings(point, trip)]
  return (
    <div className={`sign px-3.5 py-3 ${status === 'unreachable' ? '[--board:var(--color-danger)]' : isConfirmed(station) ? '' : '[--board:var(--color-unsure)]'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <Milestone km={km} />
        <div className="min-w-0 flex-[1_1_8rem]">
          <h2 className="flex items-start gap-2.5 text-title font-semibold">
            <span className="sr-only">จุดแวะที่</span>
            <Badge>{number}</Badge>
            <span className="min-w-0 flex-1">{shortName(station)}</span>
          </h2>
          <PowerLine station={station} connector={trip.dcConnector} />
          <p>{whereText(point, trip)}</p>
        </div>
      </div>
      {wait !== null && <p className="mt-2 leading-snug">{wait}</p>}
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-1.5 text-center text-note">
        <p>
          มาถึงแบตเหลือ <Flap low={status !== 'ok'}>{percentText(arrive)}</Flap>
        </p>
        <ArrowRight aria-hidden size={20} className="mb-3" />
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
      {children}
    </div>
  )
}

/** ตัวเลขพลิกเมื่อค่าเปลี่ยน */
const Flap = ({ low = false, children }: { low?: boolean; children: string }) => (
  <span key={children} className={`flap mt-0.5 ${low ? 'text-caution' : ''} ${children.length > 4 ? 'text-[min(1.125rem,5.5vw)]' : ''}`}>
    {children}
  </span>
)

type LegInfoProps = { trip: Trip; segment: Segment; turnName: string; onOthers: () => void }

/** เรื่องของช่วงก่อนถึงการ์ดนี้ */
function LegInfo({ trip, segment, turnName, onOthers }: LegInfoProps) {
  const listed = segment.points.filter((p) => canAdd(p.point.station, trip.dcConnector)).length
  return (
    <div className="mt-3 grid gap-2 empty:hidden">
      {segment.turn && (
        <p className="flex items-center gap-3 rounded-[0.875rem] border-[1.5px] border-surface bg-info px-3 py-2 font-medium text-surface">
          <Undo2 aria-hidden size={20} strokeWidth={3} className="shrink-0 -rotate-90" />
          {segment.turn.arrive !== null && segment.turn.arrive > 0 ? `ถึง${turnName} แบตเหลือ ${percentText(segment.turn.arrive)} แล้วกลับ` : `แบตไม่พอถึง${turnName}`}
        </p>
      )}
      {segment.gaps.map((g) => (
        <Caution key={g.fromKm}>
          <strong className="font-semibold">{gapText(g)}</strong> อาจมีจุดที่เรายังไม่รู้
        </Caution>
      ))}
      {segment.points.length > 0 && (
        <button type="button" onClick={onOthers} className="min-h-11 text-left underline">
          {`จุดอื่นระหว่างทาง ${listed} จุด`}
        </button>
      )}
    </div>
  )
}
