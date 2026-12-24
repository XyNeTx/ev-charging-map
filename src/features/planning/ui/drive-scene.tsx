import type { RefObject } from 'react'

const TILE = 1200
const HEIGHT = 300
/** ระยะที่วิวเลื่อนต่อการปัด 1 การ์ด */
const STEP = 640
/** จอกว้างสุดของฉาก */
const VIEW = 700

/** เนินเขาที่ปลายซ้ายกับขวาต่อกันได้พอดี */
function hill(base: number, height: number, waves: number): string {
  const points = Array.from({ length: TILE / 30 + 1 }, (_, i) => {
    const angle = (i * 30 * 2 * Math.PI) / TILE
    return `L${i * 30} ${(base - height * (0.5 + 0.32 * Math.sin(angle * waves) + 0.18 * Math.sin(angle * waves * 3 + 1))).toFixed(1)}`
  })
  return `M0 ${HEIGHT}${points.join('')}L${TILE} ${HEIGHT}Z`
}

const TREES = [
  { x: 90, size: 0.95, color: '#2d7352' },
  { x: 250, size: 0.75, color: '#5a9c54' },
  { x: 420, size: 1.1, color: '#3d8b63' },
  { x: 610, size: 0.8, color: '#2d7352' },
  { x: 790, size: 1, color: '#5a9c54' },
  { x: 960, size: 0.85, color: '#3d8b63' },
  { x: 1110, size: 1.05, color: '#2d7352' },
]

function Near() {
  return (
    <>
      <path d={`M0 246H${TILE}V${HEIGHT}H0z`} className="fill-grass" />
      {TREES.map(({ x, size, color }) => (
        <g key={x} transform={`translate(${x} 247) scale(${size})`}>
          <path d="M-3 0v-26h6V0z" fill="#6f4e37" />
          <path d="M0-70c18 0 28 12 25 26 6 13-6 24-25 24s-31-11-25-24c-3-14 7-26 25-26z" fill={color} />
        </g>
      ))}
      {Array.from({ length: TILE / 100 }, (_, i) => (
        <g key={i} transform={`translate(${i * 100 + 50} 250)`}>
          <path d="M-4 0v-18a4 4 0 0 1 8 0V0z" fill="#fff" />
          <path d="M-4-13h8v5h-8z" className="fill-danger" />
        </g>
      ))}
      <path d={`M0 250H${TILE}v44H0z`} className="fill-road" />
      <path d={`M0 252H${TILE}`} stroke="#fff" strokeWidth="3" />
      <path d={`M0 273H${TILE}`} className="stroke-caution" strokeWidth="4" strokeDasharray="28 20" />
    </>
  )
}

const LAYERS = [
  { id: 'far', speed: 0.18, art: <path d={hill(240, 105, 2)} fill="#a3c7cf" /> },
  { id: 'mid', speed: 0.45, art: <path d={hill(248, 60, 3)} fill="#7fb094" /> },
  { id: 'near', speed: 1, art: <Near /> },
]

function Pump({ verified }: { verified: boolean }) {
  const color = verified ? 'fill-sign' : 'fill-unsure'
  return (
    <g transform="translate(60 92)">
      <g className="drive-roof">
        <path d="M-46-92h104v10H-46z" fill="#fff" />
        <path d="M-46-82h104v5H-46z" className={color} />
        <path d="M-38-77h5V0h-5zM45-77h5V0h-5z" fill="#cfd4d9" />
      </g>
      <rect x="-24" y="-46" width="20" height="46" rx="4" fill="#fff" className="stroke-ink" strokeWidth="2" />
      <path d="M-13-38l-6 11h5l-2 9 8-12h-5z" className={color} />
    </g>
  )
}

function SideCar() {
  return (
    <svg viewBox="0 0 112 52" className="drive-car">
      <ellipse cx="56" cy="47" rx="52" ry="4" fill="#0004" />
      <path d="M8 28C-12 26-8 2-24-12" fill="none" strokeWidth="4" className="drive-cable stroke-ink" />
      <path d="M4 36c0-8 3-11 14-13L34 9c3-3 7-4 13-4h22c6 0 10 2 14 6l11 11c10 2 15 5 15 12v5c0 3-2 4-5 4H9c-4 0-5-2-5-7z" fill="#fff" />
      <path d="M4 36c0-3 1-6 2-8 30 4 70 4 101 0 1 2 2 4 2 6v5c0 3-2 4-5 4H9c-4 0-5-2-5-7z" fill="#d9dde1" />
      <path d="M30 22 40 11c2-2 4-3 8-3h7v14zM59 8h10c5 0 7 1 10 4l9 10H59z" fill="#23384a" />
      <path d="M103 27l6 3v4l-7-2z" className="fill-caution" />
      <path d="M4 30h5v4H4z" className="fill-danger" />
      {[27, 86].map((x) => (
        <g key={x} className="drive-wheel">
          <circle cx={x} cy="41" r="9.5" fill="#17242f" />
          <circle cx={x} cy="41" r="5" fill="#dfe7ea" />
          <path d={`M${x} 36v10M${x - 5} 41h10`} stroke="#17242f" strokeWidth="1.6" />
        </g>
      ))}
    </svg>
  )
}

/** เลื่อนฉากไปที่การ์ดที่ at (ทศนิยม = อยู่ระหว่างการ์ด) แก้ style ตรงๆ เพราะเปลี่ยนทุกเฟรมที่ปัด */
export function driveTo(scene: HTMLElement | null, at: number, plugged: boolean) {
  scene?.style.setProperty('--drive', `${-at * STEP}px`)
  scene?.style.setProperty('--turn', `${at * STEP * 3}deg`)
  scene?.toggleAttribute('data-plugged', plugged)
}

type Props = { ref: RefObject<HTMLDivElement | null>; stops: readonly { key: string; verified: boolean }[] }

/** วิวข้างทางที่เลื่อนตามการปัด เป็นภาพประกอบ ข้อมูลทั้งหมดอยู่ในการ์ด */
export function DriveScene({ ref, stops }: Props) {
  const width = STEP * (stops.length + 1) + VIEW
  return (
    <div ref={ref} aria-hidden className="drive">
      {LAYERS.map(({ id, speed, art }) => (
        <svg key={id} width={width} height={HEIGHT} className="drive-layer" style={{ transform: `translate3d(calc(var(--drive, 0px) * ${speed}), 0, 0)` }}>
          <pattern id={`drive-${id}`} width={TILE} height={HEIGHT} patternUnits="userSpaceOnUse">
            {art}
          </pattern>
          <rect width={width} height={HEIGHT} fill={`url(#drive-${id})`} />
        </svg>
      ))}
      {stops.map(({ key, verified }, i) => (
        <svg key={key} width="124" height="94" className="drive-pump" style={{ transform: `translate3d(calc(var(--drive, 0px) + ${(i + 1) * STEP}px), 0, 0)` }}>
          <Pump verified={verified} />
        </svg>
      ))}
      <SideCar />
    </div>
  )
}
