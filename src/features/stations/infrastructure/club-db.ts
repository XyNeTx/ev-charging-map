import { neon } from '@neondatabase/serverless'
import { z } from 'zod'
import { clubStationSchema, type ClubFile, type ClubStation } from '../domain/schema.ts'

/** ไม่ใช้ strictObject เพราะแต่ละแถวมี importedAt ติดมาด้วย */
const rowsSchema = z.array(z.object(clubStationSchema.shape))
const timesSchema = z.array(z.object({ importedAt: z.date() }))

export async function readClubStations(databaseUrl: string): Promise<ClubFile> {
  const sql = neon(databaseUrl)
  const rows = await sql`SELECT id, name, operator, lat, lng, kw, count, imported_at AS "importedAt" FROM clubcharge_stations ORDER BY id`
  return { importedAt: timesSchema.parse(rows)[0]?.importedAt.toISOString() ?? null, stations: rowsSchema.parse(rows) }
}

export async function countClubStations(databaseUrl: string): Promise<number> {
  const sql = neon(databaseUrl)
  await sql`CREATE TABLE IF NOT EXISTS clubcharge_stations (
    id text PRIMARY KEY,
    name text NOT NULL,
    operator text,
    lat double precision NOT NULL,
    lng double precision NOT NULL,
    kw double precision,
    count integer,
    imported_at timestamptz NOT NULL
  )`
  const [row] = z.array(z.object({ n: z.number() })).parse(await sql`SELECT count(*)::int AS n FROM clubcharge_stations`)
  return row?.n ?? 0
}

/** แทนทั้งชุดใน transaction เดียว พลาดแล้วข้อมูลเดิมยังอยู่ */
export async function replaceClubStations(databaseUrl: string, stations: readonly ClubStation[]): Promise<void> {
  const sql = neon(databaseUrl)
  await sql.transaction([
    sql`DELETE FROM clubcharge_stations`,
    sql`INSERT INTO clubcharge_stations (id, name, operator, lat, lng, kw, count, imported_at)
      SELECT id, name, operator, lat, lng, kw, count, now()
      FROM jsonb_to_recordset(${JSON.stringify(stations)}::jsonb) AS s(id text, name text, operator text, lat double precision, lng double precision, kw double precision, count integer)`,
  ])
}
