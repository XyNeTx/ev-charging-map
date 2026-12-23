import type { z } from 'zod'

export type FetchFailure = 'aborted' | 'timeout' | 'offline' | 'rate-limited' | 'http' | 'bad-response'

export class ServiceError extends Error {
  readonly failure: FetchFailure
  constructor(failure: FetchFailure, options?: ErrorOptions) {
    super(`เรียกบริการภายนอกไม่สำเร็จ: ${failure}`, options)
    this.name = 'ServiceError'
    this.failure = failure
  }
}

type Options = { timeoutMs: number; signal?: AbortSignal | undefined; fetcher?: typeof fetch | undefined; allowStatus?: readonly number[] }

/** GET แล้วตรวจด้วย zod ก่อนคืนค่า ทุกความล้มเหลวเป็น ServiceError ที่บอกสาเหตุ ห้ามใส่ URL ใน error เพราะมีพิกัดผู้ใช้ */
export async function fetchJson<T extends z.ZodType>(url: URL, schema: T, { timeoutMs, signal, fetcher = fetch, allowStatus = [] }: Options): Promise<z.output<T>> {
  const timeout = AbortSignal.timeout(timeoutMs)
  const either = signal ? AbortSignal.any([signal, timeout]) : timeout
  const cause = (error: unknown, other: FetchFailure) => new ServiceError(signal?.aborted ? 'aborted' : timeout.aborted ? 'timeout' : other, { cause: error })

  let res: Response
  try {
    res = await fetcher(url, { signal: either, referrerPolicy: 'strict-origin' })
  } catch (error) {
    throw cause(error, 'offline')
  }
  if (res.status === 429) throw new ServiceError('rate-limited')
  if (!res.ok && !allowStatus.includes(res.status)) throw new ServiceError('http')

  let body: unknown
  try {
    body = await res.json()
  } catch (error) {
    throw cause(error, 'bad-response')
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new ServiceError('bad-response', { cause: parsed.error })
  return parsed.data
}
