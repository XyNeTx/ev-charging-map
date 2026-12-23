import type { ReactNode } from 'react'
import { Sheet } from '../../../shared/ui/sheet.tsx'

const SOURCES = [
  { name: 'เส้นทาง จุดชาร์จที่ยังไม่ได้ตรวจ และสถานที่', by: '© OpenStreetMap contributors', license: 'ODbL 1.0', href: 'https://www.openstreetmap.org/copyright' },
  { name: 'แผนที่', by: 'OpenFreeMap, © OpenMapTiles', license: 'ข้อมูลจาก OpenStreetMap', href: 'https://openfreemap.org' },
  { name: 'ชื่อและพิกัดจังหวัด อำเภอ ตำบล', by: 'thai-province-data', license: 'MIT', href: 'https://github.com/kongvut/thai-province-data' },
  { name: 'พิกัดตำบลส่วนที่ขาดหรือคลาด (ปัดทศนิยม)', by: 'กรมแผนที่ทหาร และ OCHA', license: 'CC BY-IGO', href: 'https://data.humdata.org/dataset/cod-ab-tha' },
  { name: 'ที่ตั้งตัวเมืองกรุงเทพ', by: 'Natural Earth', license: 'สาธารณสมบัติ', href: 'https://www.naturalearthdata.com' },
  { name: 'จุดชาร์จ PEA VOLTA', by: 'การไฟฟ้าส่วนภูมิภาค', license: '© PEA', href: 'https://www.pea.co.th/en/knowledge/ev-charging' },
]

const SENT_TO = [
  { who: 'OSRM (router.project-osrm.org)', what: 'พิกัดต้นทางและปลายทาง เพื่อหาเส้นทาง' },
  { who: 'Photon (photon.komoot.io)', what: 'คำที่พิมพ์ เฉพาะเมื่อกด "ค้นหาสถานที่อื่น"' },
  { who: 'OpenFreeMap', what: 'บริเวณแผนที่ที่กำลังดู เพื่อโหลดภาพแผนที่' },
  { who: 'Google Maps, Apple Maps และแอปผู้ให้บริการ', what: 'พิกัดจุดชาร์จ เฉพาะเมื่อกดปุ่มนั้น' },
]

export function AboutSheet({ reportUrl, onClose }: { reportUrl: string | null; onClose: () => void }) {
  return (
    <Sheet title="เกี่ยวกับ" onClose={onClose}>
      <div className="grid gap-6">
        <Part title="ตัวเลขแบตเป็นค่าประมาณ">
          <p>คิดแบบทางราบจากค่ารถที่ตั้งไว้ ไม่รวมความเร็ว แอร์ ฝน น้ำหนัก และการขึ้นเขา ระยะเข้าจุดชาร์จเป็นค่าประมาณ ทริปแรกควรเผื่อแบตมากกว่าปกติ</p>
        </Part>
        <Part title="ไม่ใช่สถานะปัจจุบัน">
          <p>เว็บนี้ไม่รู้ว่าหัวชาร์จว่างหรือเสียอยู่ เช็กในแอปผู้ให้บริการก่อนออกเสมอ ช่วงที่ขึ้นว่า &quot;ไม่พบจุดในข้อมูลของเรา&quot; อาจมีจุดที่เรายังไม่รู้</p>
        </Part>
        <Part title="ตรวจแล้วกับยังไม่ได้ตรวจ">
          <p>ตรวจแล้ว คือมีแหล่งของผู้ให้บริการยืนยัน เกิน 90 วันจะขึ้นว่าข้อมูลเก่า ส่วนยังไม่ได้ตรวจ คือข้อมูลที่อาสาสมัครใส่ใน OpenStreetMap จุดอาจปิดไปแล้วหรือไม่มีจริง</p>
        </Part>
        <Part title="ข้อมูลของคุณ">
          <p>ต้นทาง ปลายทาง และค่ารถเก็บใน browser เครื่องนี้ เราไม่มีเซิร์ฟเวอร์เก็บข้อมูล แต่ต้องส่งบางอย่างให้บริการเหล่านี้ ซึ่งอาจเก็บ log ของตัวเอง</p>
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
            {SOURCES.map(({ name, by, license, href }) => (
              <li key={name}>
                <span className="block font-medium">{name}</span>
                <a href={href} target="_blank" rel="noreferrer" className="text-muted underline">{`${by} (${license})`}</a>
              </li>
            ))}
          </ul>
        </Part>
        {reportUrl !== null && (
          <a href={reportUrl} target="_blank" rel="noreferrer" className="button-soft grid min-h-13 place-items-center rounded-control px-4 text-name">
            แจ้งข้อมูลผิด
          </a>
        )}
      </div>
    </Sheet>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-name font-medium">{title}</h3>
      {children}
    </section>
  )
}
