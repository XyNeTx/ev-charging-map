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

/**
 * หน้าแอปทางการ ตรวจชื่อผู้เผยแพร่ใน App Store และ Google Play แล้ว brand ตรงกับ BrandId ไม่มีในนี้ = ซ่อนปุ่ม
 * open = ลิงก์ที่เปิดตัวแอปเลย ใส่เฉพาะที่เจ้าของประกาศเอง (apple-app-site-association) หรือลองบนเครื่องจริงแล้วเท่านั้น
 * เพราะลิงก์ผิดจะขึ้นข้อความผิดพลาดแทน null = เปิดได้แค่หน้าร้านแอป
 */
const app = (brand: string, name: string, appStoreId: number, googlePlayId: string, open: string | null = null) => ({
  brand,
  name,
  open,
  appStore: `https://apps.apple.com/th/app/id${appStoreId}`,
  googlePlay: `https://play.google.com/store/apps/details?id=${googlePlayId}`,
})

export const operatorApps = [
  app('pluz', 'EV Station PluZ', 6535679105, 'com.pttor.evstationpluz'),
  app('pea', 'PEA VOLTA', 1503297093, 'com.pea.peavolta'),
  app('elex', 'EleXA', 1557651291, 'egat.smd.ev'),
  app('ea', 'EA Anywhere', 6480576942, 'evapp.eaanywhere'),
  app('rever', 'ReverSharger', 1492566430, 'com.sharge.shargeapp'),
  app('sharge', 'Recharge', 6504095266, 'com.sharge.rechargeapp'),
  app('evolt', 'EVolt', 1471528625, 'th.evolt.echarge'),
  app('mea', 'MEA EV', 1321755208, 'th.mea.evcharger'),
  app('altervim', 'Altervim Super Charge', 1623559338, 'com.altervim.econnect'),
  app('spark', 'SPARK EV', 6478201256, 'hk.com.cstl.evcs.intl.spark'),
  app('onecharge', 'OneCharge', 1626951113, 'com.onecharge.app'),
  app('igreen', 'iGreen+', 6459449843, 'uni.UNIBB6F75A'),
  app('chargeplus', 'Charge+', 1481750244, 'com.chargeplus.chargeapp', 'https://app.chargeplus.com/link/'),
  app('galvanic', 'Galvanic', 1639079783, 'th.co.geoninesoftware.Galvanic'),
  app('nexmoev', 'NEXMOEV', 6737757574, 'th.co.geoninesoftware.NEXMOEV'),
  app('termfai', 'Termfai', 6741893096, 'com.pea.termfai'),
  app('tesla', 'Tesla', 582007913, 'com.teslamotors.tesla'),
]
