/** เรียงจากคำที่เจาะจงก่อน เช่น "EleX by EGAT สาขา PT" ต้องเป็น EleX */
const BRANDS = [
  { id: 'elex', match: /ele\s?x|elexa|egat|กฟผ/i },
  { id: 'pea', match: /\bpea\b|volta|provincial (electricity|power)|การไฟฟ้าส่วนภูมิภาค/i },
  { id: 'mea', match: /\bmea\b|การไฟฟ้านครหลวง/i },
  { id: 'pluz', match: /pluz|\bplux\b|\bptt\b|ป\.?ต\.?ท|พีทีที|^or$/i },
  { id: 'ea', match: /\be?a?\s?anywhere\b|^ea\b/i },
  { id: 'rever', match: /r[eê]ver/i },
  { id: 'evolt', match: /evolt/i },
  { id: 'sharge', match: /sharge/i },
  { id: 'tesla', match: /tesla/i },
  { id: 'shell', match: /shell/i },
  { id: 'altervim', match: /altervim/i },
  { id: 'spark', match: /spark/i },
  { id: 'mg', match: /\bmg\b|เอ็มจี/i },
  { id: 'gwm', match: /gwm|g-charge/i },
  { id: 'byd', match: /byd/i },
  { id: 'ginka', match: /ginka/i },
  { id: 'igreen', match: /igreen/i },
  { id: 'termfai', match: /termfai|เติมไฟ/i },
  { id: 'onecharge', match: /one\s?charge/i },
  { id: 'onion', match: /\bon-?ion\b/i },
  { id: 'chargeplus', match: /^charge\+/i },
  { id: 'galvanic', match: /galvanic/i },
  { id: 'nexmoev', match: /nex\s?moev/i },
  { id: 'bangchak', match: /bangchak|บางจาก/i },
  { id: 'caltex', match: /caltex|คาลเท็กซ์/i },
  { id: 'pt', match: /^(สถานีบริการ(น้ำมัน)? )?pt\b|\bpt$|^พีที$/i },
] as const

/** other = ไม่รู้ผู้ให้บริการ หรือเจ้าเล็กที่ไม่อยู่ในรายการ */
export type BrandId = (typeof BRANDS)[number]['id'] | 'other'

/** ชื่อนี้เอ่ยถึงเจ้านั้นไหม เช่น "Elex PT" คือ EleX ที่อยู่ในปั๊ม PT */
export const mentionsBrand = (text: string, id: BrandId) => BRANDS.some((b) => b.id === id && b.match.test(text))

/** ผู้ให้บริการสะกดได้หลายแบบในแต่ละแหล่ง ดูจากชื่อผู้ให้บริการก่อน ไม่มีจึงดูจากชื่อสถานี */
export function brandOf({ operator, name }: { operator: string | null; name: string | null }): BrandId {
  const text = operator ?? name ?? ''
  return BRANDS.find((b) => b.match.test(text))?.id ?? 'other'
}
