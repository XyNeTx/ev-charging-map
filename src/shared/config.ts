/** URL ของบริการภายนอกทั้งหมด เปลี่ยนผู้ให้บริการที่นี่ที่เดียว */
export const services = {
  mapStyleUrl: 'https://tiles.openfreemap.org/styles/positron',
  /** demo server: ไม่แสวงกำไร และไม่เกิน 1 request/วินาที */
  osrmBaseUrl: 'https://router.project-osrm.org',
  /** demo server: ค้นหานานๆ ครั้งเท่านั้น ห้ามเรียกทุกตัวอักษร */
  geocoderUrl: 'https://photon.komoot.io/api/',
  elevationUrl: 'https://api.open-meteo.com/v1/elevation',
  /** null = ซ่อนปุ่มแจ้งข้อมูลผิด */
  reportUrl: null,
} as const
