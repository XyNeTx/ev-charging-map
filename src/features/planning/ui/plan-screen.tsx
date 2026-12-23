import { ArrowLeft, ChevronDown, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { canUse } from '../../stations/domain/usable.ts'
import { describeChargers, stationName } from '../../stations/ui/labels.ts'
import type { Answer, Segment } from '../application/plan-view.ts'
import type { OnRoute } from '../domain/along.ts'
import { shownPercent } from '../domain/battery.ts'
import type { Evaluation, Trip } from '../domain/trip.ts'
import { leftText, pointWarnings } from './point-text.ts'
import { RoadCar } from './road-car.tsx'
import { Road, RoadGauge } from './road-gauge.tsx'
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
  /** จุดแวะที่เพิ่งเลือก รถจะขับไปจอด */
  parkedAt: number | null
  notices: ReactNode
  routeChoice: ReactNode
  onBack: () => void
  onReplan: () => void
  onChange: (index: number) => void
  onOpen: (point: OnRoute) => void
  onAdd: (point: OnRoute) => void
}

export function PlanScreen({ trip, answer, text, title, names, evaluation, segments, expanded, onExpand, parkedAt, notices, routeChoice, onBack, onReplan, onChange, onOpen, onAdd }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [spoken, setSpoken] = useState('')
  const sentence = `${text.title} ${text.note}`
  useEffect(() => heading.current?.focus(), [])
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(sentence), SPEAK_AFTER_MS)
    return () => clearTimeout(timer)
  }, [sentence])

  return (
    <main className="mx-auto max-w-[37.5rem] px-4 pt-4 pb-24 min-[360px]:px-5">
      <button type="button" onClick={onBack} className="-ml-2 flex min-h-11 items-center gap-2 rounded-control px-2 text-plum">
        <ArrowLeft aria-hidden size={20} />
        กลับ
      </button>
      <h1 ref={heading} tabIndex={-1} className={`mt-2 text-title font-light outline-none ${text.tone}`}>
        {text.title}
      </h1>
      <p>{text.note}</p>
      <p className="text-muted">{title}</p>
      <output className="sr-only">{spoken}</output>
      <div className="mt-4 grid gap-4">
        {notices}
        {(answer.kind === 'low' || answer.kind === 'empty') && (
          <button type="button" onClick={onReplan} className="button-main min-h-13 rounded-control px-4 text-name">
            จัดจุดแวะที่เหลือให้
          </button>
        )}
        {answer.kind === 'stuck' && <p className="rounded-control bg-low-tint p-4 text-low">ไม่พบจุดที่ไปถึงได้ในข้อมูลของเรา ลองออกด้วยแบตมากกว่านี้{routeChoice ? ' หรือเลือกอีกเส้นทาง' : ''}</p>}
        {routeChoice}
      </div>

      <ol aria-label="แผนการเดินทาง" className="relative mt-6">
        <Row name="start" gauge={<RoadGauge start={trip.startPercent} end={trip.startPercent} reserve={trip.reservePercent} first />}>
          <div className="pb-4">
            <p className="text-name">{names.from}</p>
            <p className="font-medium">{`ออกด้วย ${shownPercent(trip.startPercent)}%`}</p>
          </div>
        </Row>
        {segments.flatMap((segment, i) => {
          const stop = evaluation.stops[i]
          const rows = [
            <Row key={`leg-${i}`} gauge={<RoadGauge start={segment.leave} end={segment.arrive} reserve={trip.reservePercent} />}>
              <LegRow trip={trip} segment={segment} turnName={names.to} open={expanded === i} onToggle={() => onExpand(expanded === i ? null : i)} onOpen={onOpen} onAdd={onAdd} />
            </Row>,
          ]
          if (stop) {
            rows.push(
              <Row key={`stop-${i}`} name={String(i)} gauge={<RoadGauge start={stop.arrive} end={stop.chargeTo} reserve={trip.reservePercent} />}>
                <StopCard trip={trip} number={i + 1} stop={stop} onOpen={() => onOpen(stop.point)} onChange={() => onChange(i)} />
              </Row>,
            )
          }
          return rows
        })}
        <Row gauge={<RoadGauge start={evaluation.end.arrive} end={evaluation.end.arrive} reserve={trip.reservePercent} last />}>
          <div className="pt-4">
            <p className="text-name">{names.end}</p>
            <p className={`font-medium ${toneOf(evaluation.end.status)}`}>{leftText(evaluation.end.arrive)}</p>
          </div>
        </Row>
        <li role="presentation">
          <Road />
          <RoadCar parkedAt={parkedAt} />
        </li>
      </ol>
      <div className="mt-6">
        <Credits battery />
      </div>
    </main>
  )
}

const toneOf = (status: 'ok' | 'low' | 'unreachable') => ({ ok: '', low: 'text-low', unreachable: 'text-danger' })[status]

/** name = ที่ให้รถจอด */
function Row({ name, gauge, children }: { name?: string; gauge: ReactNode; children: ReactNode }) {
  return (
    <li data-row={name} className="flex gap-3">
      {gauge}
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  )
}

type StopCardProps = { trip: Trip; number: number; stop: Evaluation['stops'][number]; onOpen: () => void; onChange: () => void }

function StopCard({ trip, number, stop: { point, arrive, chargeTo, status }, onOpen, onChange }: StopCardProps) {
  const { station } = point
  return (
    <div className="flex flex-wrap items-start justify-end gap-3 rounded-[1.25rem] bg-ground p-3">
      <div className="flex min-w-0 flex-[1_1_10rem] items-start gap-3">
        <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-note font-medium ${station.verified ? 'bg-plum text-surface' : 'border-2 border-dashed border-plum bg-surface text-plum'}`}>
          {number}
        </span>
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
          <span className="sr-only">{`จุดแวะที่ ${number} `}</span>
          <span className="block text-name underline decoration-line underline-offset-4">{stationName(station)}</span>
          <span className="block text-note text-muted">{`กม. ${point.km.toFixed(0)}${trip.turnKm === null ? '' : point.leg === 0 ? ' ขาไป' : ' ขากลับ'}`}</span>
          <span className="mt-1 block font-medium">
            <span className={toneOf(status)}>{leftText(arrive)}</span>
            {chargeTo !== null && ` ชาร์จถึง ${shownPercent(chargeTo)}%`}
          </span>
          {pointWarnings(point, trip).map((w) => (
            <span key={w} className="block text-note text-low">
              {w}
            </span>
          ))}
        </button>
      </div>
      <button type="button" onClick={onChange} aria-label={`เปลี่ยนจุดแวะที่ ${number}`} className="button-soft min-h-11 shrink-0 rounded-control px-4">
        เปลี่ยน
      </button>
    </div>
  )
}

type LegRowProps = { trip: Trip; segment: Segment; turnName: string; open: boolean; onToggle: () => void; onOpen: (point: OnRoute) => void; onAdd: (point: OnRoute) => void }

function LegRow({ trip, segment, turnName, open, onToggle, onOpen, onAdd }: LegRowProps) {
  const usable = segment.points.filter((p) => canUse(p.point.station, trip.dcConnector)).length
  const rows = [
    ...segment.points.map(({ point, arrive }) => ({ km: point.km, key: `${point.station.key} ${point.leg}`, node: <StationRow trip={trip} point={point} arrive={arrive} onOpen={onOpen} onAdd={onAdd} /> })),
    ...segment.gaps.map((g) => ({ km: g.fromKm, key: `gap ${g.fromKm}`, node: <p className="rounded-control bg-low-tint px-4 py-3 text-low">{`${g.driveKm.toFixed(0)} กม. ไม่พบจุดในข้อมูลของเรา`}</p> })),
  ].toSorted((a, b) => a.km - b.km)
  return (
    <div className="py-3">
      {segment.turn && <p className="pb-2 text-muted">{`ถึง${turnName} ${leftText(segment.turn.arrive)} แล้วกลับ`}</p>}
      {rows.length === 0 ? (
        <p className="py-2">{`ขับ ${segment.driveKm.toFixed(0)} กม.`}</p>
      ) : (
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-11 w-full items-center gap-2 text-left">
          <span className="flex-1">
            <span className="block">{`ขับ ${segment.driveKm.toFixed(0)} กม.`}</span>
            <span className="block text-note text-muted">{segment.points.length === 0 ? 'ช่วงที่ไม่พบจุดในข้อมูลของเรา' : `ดู ${segment.points.length} จุดระหว่างทาง ใช้ได้ ${usable}`}</span>
          </span>
          <ChevronDown aria-hidden size={20} className={`shrink-0 text-plum transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
      {open && (
        <ul className="expand mt-2 grid gap-1">
          {rows.map(({ key, node }) => (
            <li key={key}>{node}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

type StationRowProps = { trip: Trip; point: OnRoute; arrive: number | null; onOpen: (point: OnRoute) => void; onAdd: (point: OnRoute) => void }

function StationRow({ trip, point, arrive, onOpen, onAdd }: StationRowProps) {
  const name = stationName(point.station)
  const reachable = arrive !== null && arrive > 0
  return (
    <div className="flex items-start gap-2 py-2">
      <button type="button" onClick={() => onOpen(point)} className="min-w-0 flex-1 text-left">
        <span className="block underline decoration-line underline-offset-4">{name}</span>
        <span className="block text-note text-muted">{`กม. ${point.km.toFixed(0)} ${describeChargers(point.station.chargers)}`}</span>
        <span className={`block text-note ${reachable ? '' : 'text-danger'}`}>{leftText(arrive)}</span>
        {pointWarnings(point, trip).map((w) => (
          <span key={w} className="block text-note text-low">
            {w}
          </span>
        ))}
      </button>
      {reachable && canUse(point.station, trip.dcConnector) && (
        <button type="button" onClick={() => onAdd(point)} aria-label={`แวะ ${name}`} className="button-soft grid size-11 shrink-0 place-items-center rounded-full">
          <Plus aria-hidden size={20} />
        </button>
      )}
    </div>
  )
}
