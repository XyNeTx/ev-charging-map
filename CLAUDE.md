# เว็บจุดชาร์จ EV

แผนและ spec: ev-charging-map-plan.md หน้าจอ: design-handoff.md
ทำเฉพาะหัวข้อที่สั่ง

## คำสั่ง
- npm run check:quick: type + lint
- npm run check: ทั้งหมด ต้องผ่านก่อนบอกว่างานเสร็จ
- npm run validate:live: ตรวจจุดชาร์จใน DB ผ่าน API ของเว็บจริง

## โครงสร้าง
แบ่งตามฟีเจอร์ใน src/features/ (stations, places, routing, planning) แล้วแบ่งชั้นในแต่ละฟีเจอร์
- domain: กฎและสูตรล้วนๆ ห้ามเรียกเครือข่ายหรืออ่านไฟล์
- application: ลำดับงานที่เว็บและสคริปต์ใช้ร่วมกัน รับ infrastructure เข้ามาเป็น parameter
- infrastructure: ติดต่อบริการภายนอก
- ui: หน้าจอ ห้ามเรียก infrastructure ตรงๆ ให้ src/app ส่งเข้ามาเป็น props
- src/shared: ของกลางที่ไม่รู้จักฟีเจอร์ ส่วน src/app และ scripts เป็นที่ประกอบทุกชั้น
- มีแค่ planning ที่ใช้ domain และ ui ของฟีเจอร์อื่นได้ lint บังคับกฎ import เหล่านี้

## กฎ
- เสนอแผนก่อนเขียนโค้ด แก้เฉพาะที่สั่ง
- 1 commit ต่อ 1 เรื่อง และต้องผ่าน npm run check
- ห้ามใช้ any, @ts-ignore, oxlint-disable หรือผ่อนกฎ lint/tsconfig
- ห้ามเพิ่ม dependency โดยไม่ถาม
- ห้ามแก้ tests/expected-battery.json หรือวิธีเทียบผล ไม่ว่าด้วยเครื่องมือใด
  ถ้า test ไม่ผ่านให้แก้โค้ด
- จุดชาร์จอยู่ใน Neon Postgres ไม่ใช่ใน repo เขียนผ่านสคริปต์ที่ตรวจข้อมูลก่อนเท่านั้น ห้ามรัน SQL แก้เอง
  จุดที่ตรวจแล้วและจุดรอตรวจ: npm run stations:pull แล้วแก้ .stations/stations.json แล้ว npm run stations:push
  ชุดอื่น: npm run import:ev-station-external แล้ว npm run import:nearby
  AI ที่หาจุดใหม่มาใส่ ทำตาม docs/ev-station-external.md ทุกจุดต้องมีลิงก์ที่มา ไม่รู้ให้เว้น
- ห้ามแก้ data/osm-places.json และ data/places.json ด้วยมือ ให้รัน npm run import:places
  และ npm run build:places
- ห้ามแต่งข้อมูลจุดชาร์จ ข้อมูลทดสอบให้อยู่ใน tests/ เท่านั้น
- ห้ามฝังค่ารถไว้ในโค้ด ให้อยู่ใน data/vehicles.json หรือตั้งค่าของผู้ใช้
- ห้ามใส่พิกัดบ้าน ข้อมูลส่วนตัว หรือ API key ใน repo
- ห้ามใส่ต้นทางหรือปลายทางของผู้ใช้ใน URL, log หรือ analytics
- ห้ามเรียก OSRM, geocoder หรือ Overpass จริงใน test และ CI
- ห้าม merge หรือ push เข้า main เอง
