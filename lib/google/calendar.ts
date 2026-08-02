import type { SupabaseClient } from '@supabase/supabase-js'

// ponytail: ยิง REST ตรงด้วย fetch — googleapis ลากมาทั้งก้อนหลายสิบเมกะไบต์เพื่อใช้ 4 endpoint
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3'
export const SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'openid', 'email']

export type GoogleEvent = { id: string; meetUrl: string | null; htmlLink: string | null }

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
}

export function redirectUri() {
  return process.env.GOOGLE_REDIRECT_URI ?? 'http://localhost:3000/api/google/callback'
}

export function consentUrl(state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent', // บังคับให้ได้ refresh_token กลับมาเสมอ แม้เคยกดอนุญาตแล้ว
    state,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`
}

export async function exchangeCode(code: string) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(),
      grant_type: 'authorization_code',
    }),
  })
  if (!res.ok) throw new Error(`แลก code กับ Google ไม่สำเร็จ: ${await res.text()}`)
  return (await res.json()) as { refresh_token?: string; access_token: string; id_token?: string }
}

async function accessToken(refreshToken: string) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      grant_type: 'refresh_token',
    }),
  })
  if (!res.ok) throw new Error(`ต่ออายุ token ของ Google ไม่สำเร็จ: ${await res.text()}`)
  return ((await res.json()) as { access_token: string }).access_token
}

export type Connection = { refresh_token: string; calendar_id: string; account_email: string | null }

export async function getConnection(db: SupabaseClient): Promise<Connection | null> {
  if (!googleConfigured()) return null
  const { data } = await db
    .from('google_tokens')
    .select('refresh_token, calendar_id, account_email')
    .eq('id', 'default')
    .maybeSingle()
  return (data as Connection) ?? null
}

type EventInput = {
  summary: string
  description: string
  startsAt: string
  endsAt: string
  attendees: string[]
}

async function call(connection: Connection, path: string, init: RequestInit & { query?: string } = {}) {
  const token = await accessToken(connection.refresh_token)
  const res = await fetch(`${CALENDAR_API}${path}${init.query ? `?${init.query}` : ''}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers },
  })
  if (!res.ok) throw new Error(`Google Calendar ตอบกลับ ${res.status}: ${await res.text()}`)
  return res.status === 204 ? null : await res.json()
}

const eventBody = (input: EventInput) => ({
  summary: input.summary,
  description: input.description,
  start: { dateTime: input.startsAt, timeZone: 'Asia/Bangkok' },
  end: { dateTime: input.endsAt, timeZone: 'Asia/Bangkok' },
  attendees: input.attendees.map((email) => ({ email })),
})

const meetOf = (event: { conferenceData?: { entryPoints?: { entryPointType: string; uri: string }[] }; hangoutLink?: string }) =>
  event.hangoutLink ??
  event.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === 'video')?.uri ??
  null

/** conferenceDataVersion=1 คือสิ่งที่ทำให้ Google สร้าง Meet link ให้ ถ้าไม่ใส่จะได้ event เปล่า */
export async function createEvent(connection: Connection, input: EventInput): Promise<GoogleEvent> {
  const event = await call(connection, `/calendars/${encodeURIComponent(connection.calendar_id)}/events`, {
    method: 'POST',
    query: 'conferenceDataVersion=1&sendUpdates=all',
    body: JSON.stringify({
      ...eventBody(input),
      conferenceData: {
        createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } },
      },
    }),
  })
  return { id: event.id, meetUrl: meetOf(event), htmlLink: event.htmlLink ?? null }
}

export async function updateEvent(connection: Connection, eventId: string, input: EventInput): Promise<GoogleEvent> {
  const event = await call(
    connection,
    `/calendars/${encodeURIComponent(connection.calendar_id)}/events/${encodeURIComponent(eventId)}`,
    { method: 'PATCH', query: 'conferenceDataVersion=1&sendUpdates=all', body: JSON.stringify(eventBody(input)) },
  )
  return { id: event.id, meetUrl: meetOf(event), htmlLink: event.htmlLink ?? null }
}

export async function deleteEvent(connection: Connection, eventId: string) {
  await call(connection, `/calendars/${encodeURIComponent(connection.calendar_id)}/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    query: 'sendUpdates=all',
  })
}

/** ช่วงที่ผู้เข้าร่วมไม่ว่างตามปฏิทิน Google จริง — ใช้วาดทับตารางสัปดาห์ */
export async function freeBusy(connection: Connection, emails: string[], timeMin: string, timeMax: string) {
  const data = await call(connection, '/freeBusy', {
    method: 'POST',
    body: JSON.stringify({ timeMin, timeMax, timeZone: 'Asia/Bangkok', items: emails.map((id) => ({ id })) }),
  })
  const calendars = (data?.calendars ?? {}) as Record<string, { busy?: { start: string; end: string }[] }>
  return Object.entries(calendars).flatMap(([email, value]) =>
    (value.busy ?? []).map((slot) => ({ email, start: slot.start, end: slot.end })),
  )
}
