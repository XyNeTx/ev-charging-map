import type { ReactNode } from 'react'
import { Caution } from '../../../shared/ui/caution.tsx'
import { Fold } from '../../../shared/ui/fold.tsx'
import { Sheet } from '../../../shared/ui/sheet.tsx'

const SIGNS = [
  { name: 'ป้ายเขียว', color: 'border-surface bg-sign outline-2 outline-sign', meaning: 'จุดชาร์จที่ผู้ให้บริการหรือหน่วยงานรัฐเผยแพร่เอง หรือมาจากแหล่งภายนอกที่เรานับว่ายืนยันแล้ว อาจเป็นข้อมูลเก่า ดูวันที่ในรายละเอียด' },
  { name: 'ป้ายส้ม', color: 'border-dashed border-surface bg-unsure outline-2 outline-unsure', meaning: 'มาจาก OpenStreetMap หรือชุดข้อมูลสถานที่แบบเปิด เรายังไม่ได้ยืนยัน อาจปิดไปแล้วหรือไม่มีจริง' },
  { name: 'ป้ายเหลือง', color: 'border-ink bg-caution', meaning: 'เรื่องที่ควรระวัง' },
  { name: 'ป้ายแดง', color: 'border-surface bg-danger outline-2 outline-danger', meaning: 'แบตไม่พอ หรือไปต่อไม่ได้' },
]

/** terms = ตัวเต็มของเงื่อนไข ไฟล์ใน /licenses ต้องไปกับเว็บเพราะเงื่อนไขกำหนดให้แนบ */
const SOURCES: readonly { name: string; by: string; license: string; href: string; terms?: string }[] = [
  { name: 'เส้นทาง จุดชาร์จที่ยังไม่ยืนยัน สถานที่ และร้านรอบจุดชาร์จ', by: '© OpenStreetMap contributors', license: 'ODbL 1.0', href: 'https://www.openstreetmap.org/copyright', terms: 'https://opendatacommons.org/licenses/odbl/1-0/' },
  { name: 'แผนที่', by: 'OpenFreeMap, © OpenMapTiles', license: 'ข้อมูลจาก OpenStreetMap', href: 'https://openfreemap.org' },
  { name: 'ความสูงตามเส้นทาง', by: 'Open-Meteo จาก Copernicus DEM', license: 'CC BY 4.0', href: 'https://open-meteo.com/en/docs/elevation-api', terms: 'https://creativecommons.org/licenses/by/4.0/' },
  { name: 'ชื่อและพิกัดจังหวัด อำเภอ ตำบล', by: 'thai-province-data, © 2025 Kongvut Sangkla', license: 'MIT', href: 'https://github.com/kongvut/thai-province-data', terms: '/licenses/thai-province-data.txt' },
  { name: 'พิกัดตำบลส่วนที่ขาดหรือคลาด (ปัดทศนิยม)', by: 'กรมแผนที่ทหาร และ OCHA', license: 'CC BY-IGO', href: 'https://data.humdata.org/dataset/cod-ab-tha', terms: 'https://creativecommons.org/licenses/by/3.0/igo/' },
  { name: 'ที่ตั้งตัวเมืองกรุงเทพ', by: 'Natural Earth', license: 'สาธารณสมบัติ', href: 'https://www.naturalearthdata.com' },
  { name: 'จุดชาร์จในสระบุรี สุพรรณบุรี สิงห์บุรี ตราด และนครราชสีมา', by: 'สำนักงานจังหวัด ผ่าน data.go.th', license: 'Open Data Common', href: 'https://data.go.th' },
  { name: 'ชนิดหัวของ PluZ บางจุดในตราด', by: 'สมาคมยานยนต์ไฟฟ้าไทย (EVAT) ผ่าน evdrivehub.com', license: 'ไม่พบเงื่อนไขการนำไปใช้ซ้ำ', href: 'https://evdrivehub.com/article/Updated-10-Charging-stations' },
  { name: 'สัดส่วนชนิดหัวของแต่ละผู้ให้บริการ ณ 30 ก.ย. 2026', by: 'สมาคมยานยนต์ไฟฟ้าไทย (EVAT)', license: '© EVAT', href: 'https://evat.or.th/wp-content/uploads/2026/10/EVAT09_Charging-Station-2026_Sep.pdf' },
  { name: 'จุดชาร์จ EleX by EGAT', by: 'กฟผ.', license: '© กฟผ.', href: 'https://elexaev.com/station-maps-th/' },
  { name: 'จุดชาร์จมหาวิทยาลัยราชภัฏเพชรบูรณ์', by: 'มหาวิทยาลัยราชภัฏเพชรบูรณ์', license: '© มหาวิทยาลัยราชภัฏเพชรบูรณ์', href: 'https://ev.pcru.ac.th' },
  { name: 'Tesla Supercharger', by: 'Tesla', license: '© Tesla', href: 'https://www.tesla.com/th_TH/findus/list/superchargers/Thailand' },
  { name: 'จุดชาร์จเติมไฟ (Termfai)', by: 'การไฟฟ้าส่วนภูมิภาค', license: '© การไฟฟ้าส่วนภูมิภาค', href: 'https://termfai.pea.co.th/th/stations' },
  { name: 'ปั๊ม PTT และ Shell ที่มีที่ชาร์จ และร้านรอบจุดชาร์จ', by: 'All the Places', license: 'CC0 1.0', href: 'https://www.alltheplaces.xyz', terms: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  { name: 'จุดชาร์จที่ยังไม่ยืนยันบางส่วน', by: '© Foursquare Labs, Inc.', license: 'Apache 2.0', href: 'https://opensource.foursquare.com/os-places/', terms: '/licenses/apache-2.0.txt' },
  { name: 'จุดชาร์จที่ยังไม่ยืนยันบางส่วน (สถานที่จาก Meta และ Uberall)', by: 'Overture Maps Foundation', license: 'CDLA Permissive 2.0', href: 'https://overturemaps.org', terms: '/licenses/cdla-permissive-2.0.txt' },
  { name: 'จุดชาร์จ PEA VOLTA', by: 'การไฟฟ้าส่วนภูมิภาค', license: '© PEA', href: 'https://www.pea.co.th/en/knowledge/ev-charging' },
  { name: 'เวลาเปิดและจุดเพิ่มเติมของ PEA VOLTA จากแผนที่สถานี', by: 'การไฟฟ้าส่วนภูมิภาค', license: 'ไม่พบเงื่อนไขการนำไปใช้ซ้ำ', href: 'https://peavoltaev.pea.co.th/pea-volta-charging-stations/' },
]

const SENT_TO = [
  { who: 'OSRM (router.project-osrm.org)', what: 'พิกัดต้นทางและปลายทาง รวมถึงตำแหน่งของคุณเมื่อกดใช้ หรือตอนเปิดเว็บบนจอกว้างถ้าเคยอนุญาตตำแหน่งไว้แล้ว เพื่อหาเส้นทาง' },
  { who: 'Open-Meteo', what: 'พิกัดตามเส้นทาง เพื่อหาความสูง' },
  { who: 'Photon (photon.komoot.io)', what: 'คำที่พิมพ์ เฉพาะเมื่อกด "ค้นหาเพิ่มจากอินเทอร์เน็ต"' },
  { who: 'OpenFreeMap', what: 'บริเวณแผนที่ที่กำลังดู เพื่อโหลดภาพแผนที่' },
  { who: 'Google Maps, Apple Maps และแอปผู้ให้บริการ', what: 'พิกัดจุดชาร์จ เฉพาะเมื่อกดปุ่มนั้น' },
]

export function AboutSheet({ reportUrl, onClose }: { reportUrl: string | null; onClose: () => void }) {
  return (
    <Sheet title="เว็บนี้ทำงานยังไง" tone="info" onClose={onClose}>
      <div className="[&>details]:first-of-type:mt-3">
        <Caution>เราไม่รู้ว่าหัวชาร์จว่างหรือเสียอยู่ เช็กในแอปผู้ให้บริการก่อนออกทุกครั้ง</Caution>
        <Part title="สีของป้าย" open>
          <ul className="grid gap-2">
            {SIGNS.map(({ name, color, meaning }) => (
              <li key={name} className="flex items-center gap-3">
                <span aria-hidden className={`m-0.5 size-7 shrink-0 rounded-lg border-2 ${color}`} />
                <span>
                  <span className="block font-medium">{name}</span>
                  <span className="text-muted">{meaning}</span>
                </span>
              </li>
            ))}
          </ul>
        </Part>
        <Part title="แบตเป็นค่าประมาณ">
          <p>คิดจากค่ารถที่ตั้งไว้กับทางขึ้นลงเขาตามเส้นทาง ยังไม่รวมความเร็ว แอร์ ฝน และน้ำหนัก ความสูงเป็นของพื้นดิน สะพานและอุโมงค์จึงคลาดได้ ระยะเข้าจุดชาร์จเป็นค่าประมาณบนทางราบ ทริปแรกควรเผื่อแบตมากกว่าปกติ</p>
        </Part>
        <Part title="เราอาจไม่รู้จักทุกจุด">
          <p>ไทยมีสถานีราว 4,600 แห่ง เรายังไม่รู้จักอีกมาก เพราะบางเจ้าไม่อนุญาตให้นำรายชื่อไปเผยแพร่ หลายจุดบอกแค่ว่ามีที่ชาร์จแต่ไม่บอกชนิดหัว ระบบจึงไม่จัดให้แวะเอง ยกเว้นเจ้าที่น่าจะเป็น CCS2 ตามสถิติของสมาคมยานยนต์ไฟฟ้าไทยหรือข้อมูลของ PEA เมื่อจุดที่ยืนยันแล้วพาไปไม่ถึง ซึ่งจะมีคำเตือนกำกับ ช่วงที่ขึ้นว่า &quot;เราไม่พบจุดชาร์จ&quot; หรือ &quot;ไม่พบจุดที่รู้ว่าใช้กับรถนี้ได้&quot; อาจมีจุดที่เรายังไม่รู้ ถ้าข้อมูลตรวจไว้เกิน 90 วัน หน้าแผนจะบอกวันที่ตรวจ</p>
        </Part>
        <Part title="ข้อมูลของคุณ">
          <p>ต้นทาง ปลายทาง และค่ารถเก็บใน browser เครื่องนี้ ตำแหน่งจาก GPS ไม่เก็บ เว้นแต่คุณกดเก็บแผนที่ใช้ตำแหน่งนั้น แผนที่เก็บไว้ลบได้ในหน้าวางแผน เซิร์ฟเวอร์ของเราส่งแค่รายชื่อจุดชาร์จ ไม่รับและไม่เก็บข้อมูลเหล่านี้ แต่ต้องส่งบางอย่างให้บริการเหล่านี้ ซึ่งอาจเก็บ log ของตัวเอง</p>
          <ul className="mt-2 grid gap-2">
            {SENT_TO.map(({ who, what }) => (
              <li key={who}>
                <span className="block font-medium">{who}</span>
                <span className="text-muted">{what}</span>
              </li>
            ))}
          </ul>
        </Part>
        <Part title="ที่มาของข้อมูล">
          <ul className="grid gap-2">
            {SOURCES.map(({ name, by, license, href, terms }) => (
              <li key={name}>
                <span className="block font-medium">{name}</span>
                <a href={href} target="_blank" rel="noreferrer" className="text-muted underline">
                  {terms === undefined ? `${by} (${license})` : by}
                </a>
                {terms !== undefined && (
                  <>
                    {' '}
                    <a href={terms} target="_blank" rel="noreferrer" className="text-muted underline">{`(${license})`}</a>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Part>
        {reportUrl !== null && (
          <a href={reportUrl} target="_blank" rel="noreferrer" className="button-soft mt-3">
            แจ้งข้อมูลผิด
          </a>
        )}
      </div>
    </Sheet>
  )
}

const Part = ({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) => (
  <Fold title={title} open={open}>
    {children}
  </Fold>
)
