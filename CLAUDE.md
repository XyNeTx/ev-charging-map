# เว็บจุดชาร์จ EV

แผนและ spec: ev-charging-map-plan.md หน้าจอ: design-handoff.md
ทำเฉพาะหัวข้อที่สั่ง

## คำสั่ง
- npm run check:quick: type + lint
- npm run check: ทั้งหมด ต้องผ่านก่อนบอกว่างานเสร็จ

## กฎ
- เสนอแผนก่อนเขียนโค้ด แก้เฉพาะที่สั่ง
- 1 commit ต่อ 1 เรื่อง และต้องผ่าน npm run check
- ห้ามใช้ any, @ts-ignore, oxlint-disable หรือผ่อนกฎ lint/tsconfig
- ห้ามเพิ่ม dependency โดยไม่ถาม
- ห้ามแก้ tests/expected-battery.json หรือวิธีเทียบผล ไม่ว่าด้วยเครื่องมือใด
  ถ้า test ไม่ผ่านให้แก้โค้ด
- ห้ามแก้ data/osm-stations.json ด้วยมือ ให้รัน npm run import:osm
- ห้ามแต่งข้อมูลจุดชาร์จ ข้อมูลทดสอบให้อยู่ใน tests/ เท่านั้น
- ห้ามฝังค่ารถไว้ในโค้ด ให้อยู่ใน data/vehicles.json หรือตั้งค่าของผู้ใช้
- ห้ามใส่พิกัดบ้าน ข้อมูลส่วนตัว หรือ API key ใน repo
- ห้ามใส่ต้นทางหรือปลายทางของผู้ใช้ใน URL, log หรือ analytics
- ห้ามเรียก OSRM, geocoder หรือ Overpass จริงใน test และ CI
- ห้าม merge หรือ push เข้า main เอง
