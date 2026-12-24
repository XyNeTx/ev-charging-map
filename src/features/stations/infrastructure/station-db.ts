import { neon } from '@neondatabase/serverless'
import { z } from 'zod'
import { stationSetsSchema, type StationHistory, type StationSets, type StationStore } from '../domain/sets.ts'

const rowsSchema = z.array(z.object({ id: z.int(), name: z.string(), data: z.unknown() }))
const oneSetSchema = z.custom<Partial<StationSets>>((data) => stationSetsSchema.partial().safeParse(data).success, 'ข้อมูลรุ่นนี้ไม่ตรงกับรูปแบบที่ใช้อยู่ตอนนี้')
const historySchema = z.array(z.object({ id: z.int(), name: z.string(), savedAt: z.coerce.date() }))

const NAMES = Object.keys(stationSetsSchema.shape)
/** จำนวนชุดเก่าที่เก็บไว้ย้อนกลับ ต่อชื่อ */
const KEEP = 30

/** ทุกการบันทึกเป็นแถวใหม่ แถวล่าสุดของแต่ละชื่อคือชุดที่ใช้อยู่ แถวเก่าไว้ย้อนกลับ เกิน KEEP แล้วลบ เพื่อไม่ให้ DB เต็ม */
export function createStationDb(databaseUrl: string): StationStore & StationHistory {
  const sql = neon(databaseUrl)
  return {
    async read() {
      const rows = rowsSchema.parse(await sql`SELECT DISTINCT ON (name) id, name, data FROM station_sets WHERE name = ANY(${NAMES}) ORDER BY name, id DESC`)
      return { version: Math.max(0, ...rows.map((r) => r.id)), sets: stationSetsSchema.parse(Object.fromEntries(rows.map((r) => [r.name, r.data]))) }
    },
    async save(changes, version) {
      const rows = JSON.stringify(Object.entries(changes).map(([name, data]) => ({ name, data })))
      const [, , saved] = await sql.transaction([
        sql`CREATE TABLE IF NOT EXISTS station_sets (
          id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          name text NOT NULL,
          data jsonb NOT NULL,
          saved_at timestamptz NOT NULL DEFAULT now()
        )`,
        sql`LOCK TABLE station_sets IN EXCLUSIVE MODE`,
        sql`INSERT INTO station_sets (name, data)
          SELECT name, data FROM jsonb_to_recordset(${rows}::jsonb) AS s(name text, data jsonb)
          WHERE (SELECT coalesce(max(id), 0) FROM station_sets) = ${version}
          RETURNING name`,
        sql`DELETE FROM station_sets WHERE id IN (
          SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY name ORDER BY id DESC) AS age FROM station_sets) AS s WHERE age > ${KEEP}
        )`,
      ])
      return z.array(z.unknown()).parse(saved).length > 0
    },
    async history() {
      return historySchema.parse(await sql`SELECT id, name, saved_at AS "savedAt" FROM station_sets WHERE name = ANY(${NAMES}) ORDER BY id DESC`)
    },
    async readOld(id) {
      const [row] = rowsSchema.parse(await sql`SELECT id, name, data FROM station_sets WHERE id = ${id}`)
      return row ? oneSetSchema.parse({ [row.name]: row.data }) : null
    },
  }
}
