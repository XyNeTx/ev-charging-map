import type { BrandId } from '../domain/brand.ts'
import { BRAND_STYLES } from './brand-style.ts'

const WIDTH = 44
const BADGE = 32
const HEIGHT = 40
export const PIN_PIXEL_RATIO = 2
const MAX_FONT = 14

export const pinImageId = (brand: BrandId, verified: boolean) => `${brand}-${verified ? 'verified' : 'unverified'}`

type Colors = { surface: string; verified: string; unverified: string }

/** ป้ายสีของผู้ให้บริการ ขอบทึบ = ยืนยันแล้ว ขอบประ = ยังไม่ยืนยัน เพื่อให้แยกได้โดยไม่ใช้สีอย่างเดียว */
function drawPin(brand: BrandId, verified: boolean, colors: Colors, fontFamily: string): ImageData | null {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * PIN_PIXEL_RATIO
  canvas.height = HEIGHT * PIN_PIXEL_RATIO
  const pen = canvas.getContext('2d')
  if (!pen) return null
  const { label, color } = BRAND_STYLES[brand]
  const ring = verified ? colors.verified : colors.unverified
  pen.scale(PIN_PIXEL_RATIO, PIN_PIXEL_RATIO)

  pen.fillStyle = ring
  pen.beginPath()
  pen.moveTo(WIDTH / 2 - 6, BADGE - 1)
  pen.lineTo(WIDTH / 2 + 6, BADGE - 1)
  pen.lineTo(WIDTH / 2, HEIGHT)
  pen.fill()

  pen.fillStyle = colors.surface
  pen.beginPath()
  pen.roundRect(0, 0, WIDTH, BADGE, 9)
  pen.fill()
  pen.strokeStyle = ring
  pen.lineWidth = 2.5
  if (!verified) pen.setLineDash([5, 3])
  pen.beginPath()
  pen.roundRect(1.5, 1.5, WIDTH - 3, BADGE - 3, 8)
  pen.stroke()
  pen.fillStyle = color
  pen.beginPath()
  pen.roundRect(4, 4, WIDTH - 8, BADGE - 8, 5)
  pen.fill()

  pen.fillStyle = colors.surface
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  let size = MAX_FONT
  do pen.font = `700 ${size}px ${fontFamily}`
  while (pen.measureText(label).width > WIDTH - 11 && --size > 8)
  pen.fillText(label, WIDTH / 2, BADGE / 2 + 0.5)
  return pen.getImageData(0, 0, canvas.width, canvas.height)
}

/** ภาพหมุดของทุกเจ้า สร้างครั้งเดียวตอนเปิดแผนที่ */
export function pinImages(colors: Colors, fontFamily: string): { id: string; image: ImageData }[] {
  const brands = Object.keys(BRAND_STYLES).filter((id): id is BrandId => id in BRAND_STYLES)
  return brands.flatMap((brand) =>
    [true, false].flatMap((verified) => {
      const image = drawPin(brand, verified, colors, fontFamily)
      return image ? [{ id: pinImageId(brand, verified), image }] : []
    }),
  )
}
