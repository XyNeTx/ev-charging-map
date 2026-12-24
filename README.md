# ev-charging-map

เว็บวางแผนชาร์จรถไฟฟ้าในไทย พิมพ์ต้นทางกับปลายทางแล้วบอกว่าต้องแวะชาร์จที่ไหน ถึงแล้วแบตเหลือเท่าไร และหาจุดชาร์จใกล้ตัว

ใช้งาน: https://ev-charging-map-zeta.vercel.app/

- แผนและ spec: [ev-charging-map-plan.md](ev-charging-map-plan.md) หน้าจอ: [design-handoff.md](design-handoff.md) กฎการทำงาน: [CLAUDE.md](CLAUDE.md)
- ต้องใช้ Node 26: `npm ci` แล้ว `npm run dev`
- ก่อน commit: `npm run check`
- ดึงข้อมูลใหม่ (รันเอง ไม่อยู่ใน CI): `npm run import:osm`, `npm run import:open`, `npm run import:pea` แล้วจบด้วย `npm run import:nearby`
- ข้อมูลแต่ละชุดมีเงื่อนไขของตัวเอง ดูในหน้า "เกี่ยวกับ" ของเว็บ และ [public/licenses](public/licenses)
