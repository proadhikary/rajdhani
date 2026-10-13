import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.')
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  realtime: { params: { eventsPerSecond: 20 } },
})

/** Staff log in with a phone number; Supabase Auth stores it as a synthetic email. */
export const phoneToEmail = (phone: string) => `${phone.replace(/\D/g, '').slice(-10)}@rajdhani.staff`

/** Call the Netlify staff-management function. */
export async function staffApi<T = unknown>(body: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  let res: Response
  try {
    res = await fetch('/api/staff', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Could not reach the server.')
  }
  const text = await res.text()
  let json: Record<string, unknown> = {}
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(
      res.status === 404
        ? 'Staff API not found. Locally, run `npm run dev:netlify` instead of `npm run dev`.'
        : `Server error (${res.status})`,
    )
  }
  if (!res.ok) throw new Error(String(json.error ?? `Server error (${res.status})`))
  return json as T
}
