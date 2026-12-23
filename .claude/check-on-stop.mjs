import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

// บังคับแก้ 1 รอบ แล้วปล่อยให้หยุดได้ กันวนไม่จบ (CI เป็นด่านสุดท้าย)
if (JSON.parse(readFileSync(0, 'utf8')).stop_hook_active) process.exit(0)
if (!existsSync('node_modules') || !readFileSync('package.json', 'utf8').includes('"check:quick"')) process.exit(0)

const r = spawnSync('npm run check:quick', { shell: true, encoding: 'utf8' })
if (r.status !== 0) {
  console.error(`check:quick ไม่ผ่าน ให้แก้ก่อนจบงาน\n${r.stdout}${r.stderr}`.slice(-6000))
  process.exit(2)
}
