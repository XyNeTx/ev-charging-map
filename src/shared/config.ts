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

/** หน้าแอปทางการของผู้ให้บริการ operators เทียบกับชื่อในข้อมูลแบบตัวพิมพ์เล็ก ไม่มีในนี้ = ซ่อนปุ่ม */
export const operatorApps = [
  {
    name: 'PEA VOLTA',
    operators: ['pea volta', 'pea', 'provincial electricity authority'],
    appStore: 'https://apps.apple.com/th/app/pea-volta/id1503297093',
    googlePlay: 'https://play.google.com/store/apps/details?id=com.pea.peavolta',
  },
  {
    name: 'EleXA',
    operators: ['elex by egat', 'elexa', 'elex', 'egat'],
    appStore: 'https://apps.apple.com/th/app/elexa/id1557651291',
    googlePlay: 'https://play.google.com/store/apps/details?id=egat.smd.ev',
  },
]
