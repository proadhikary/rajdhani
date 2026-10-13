import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Config } from '@netlify/functions'

/**
 * Staff management API. Creating / deleting auth users and resetting
 * passwords needs the Supabase secret key, so it must run server-side.
 *
 *   POST /api/staff  { action: 'bootstrap', name, phone, password }   (only when no admin exists)
 *   POST /api/staff  { action: 'list' }                                 (admin)
 *   POST /api/staff  { action: 'create', name, phone, password, role }  (admin)
 *   POST /api/staff  { action: 'update', id, name?, role?, active?, password? } (admin)
 *   POST /api/staff  { action: 'delete', id }                           (admin)
 */

const ROLES = ['admin', 'cashier', 'handler'] as const
type Role = (typeof ROLES)[number]

const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const phoneToEmail = (phone: string) => `${phone}@rajdhani.staff`
const cleanPhone = (p: unknown) => String(p ?? '').replace(/\D/g, '').slice(-10)

export default async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  if (!url || !secret) {
    return json({ error: 'Server is missing SUPABASE_SECRET_KEY. Add it in Netlify → Site settings → Environment variables.' }, 500)
  }

  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  const action = body.action

  // ---- First-run setup: create the very first admin -------------------
  if (action === 'bootstrap') {
    const { count, error } = await admin
      .from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin')
    if (error) return json({ error: `Database not ready: ${error.message}. Did you run supabase/schema.sql?` }, 500)
    if ((count ?? 0) > 0) return json({ error: 'An admin already exists. Please log in.' }, 403)
    return createStaff(admin, { ...body, role: 'admin' })
  }

  // ---- Everything else requires a signed-in admin ---------------------
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Not signed in' }, 401)
  const { data: userData, error: userErr } = await admin.auth.getUser(token)
  if (userErr || !userData.user) return json({ error: 'Session expired, please log in again' }, 401)
  const { data: me } = await admin
    .from('profiles').select('role, active').eq('id', userData.user.id).single()
  if (!me || me.role !== 'admin' || !me.active) return json({ error: 'Admins only' }, 403)

  switch (action) {
    case 'list': {
      const { data, error } = await admin.from('profiles').select('*').order('created_at')
      if (error) return json({ error: error.message }, 500)
      return json({ staff: data })
    }
    case 'create':
      return createStaff(admin, body)
    case 'update': {
      const id = String(body.id ?? '')
      if (!id) return json({ error: 'Missing id' }, 400)
      const patch: Record<string, unknown> = {}
      if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name.trim()
      if (typeof body.active === 'boolean') patch.active = body.active
      if (body.role !== undefined) {
        if (!ROLES.includes(body.role as Role)) return json({ error: 'Invalid role' }, 400)
        patch.role = body.role
      }
      if (id === userData.user.id && (patch.active === false || (patch.role && patch.role !== 'admin'))) {
        return json({ error: 'You cannot demote or deactivate yourself' }, 400)
      }
      if (typeof body.password === 'string' && body.password) {
        if (body.password.length < 6) return json({ error: 'Password must be at least 6 characters' }, 400)
        const { error } = await admin.auth.admin.updateUserById(id, { password: body.password })
        if (error) return json({ error: error.message }, 400)
      }
      if (Object.keys(patch).length) {
        const { error } = await admin.from('profiles').update(patch).eq('id', id)
        if (error) return json({ error: error.message }, 400)
      }
      return json({ ok: true })
    }
    case 'delete': {
      const id = String(body.id ?? '')
      if (id === userData.user.id) return json({ error: 'You cannot delete yourself' }, 400)
      const { error } = await admin.auth.admin.deleteUser(id)
      if (error) return json({ error: error.message }, 400)
      return json({ ok: true })
    }
    default:
      return json({ error: 'Unknown action' }, 400)
  }
}

async function createStaff(admin: SupabaseClient, body: Record<string, unknown>) {
  const name = String(body.name ?? '').trim()
  const phone = cleanPhone(body.phone)
  const password = String(body.password ?? '')
  const role = body.role as Role
  if (!name) return json({ error: 'Name is required' }, 400)
  if (phone.length !== 10) return json({ error: 'Enter a 10-digit phone number' }, 400)
  if (password.length < 6) return json({ error: 'Password must be at least 6 characters' }, 400)
  if (!ROLES.includes(role)) return json({ error: 'Invalid role' }, 400)

  const { data, error } = await admin.auth.admin.createUser({
    email: phoneToEmail(phone),
    password,
    email_confirm: true,
    user_metadata: { name, phone },
  })
  if (error) {
    const msg = /already/i.test(error.message) ? 'This phone number is already registered' : error.message
    return json({ error: msg }, 400)
  }
  const { error: pErr } = await admin.from('profiles').insert({ id: data.user.id, name, phone, role })
  if (pErr) {
    await admin.auth.admin.deleteUser(data.user.id)
    return json({ error: pErr.message }, 400)
  }
  return json({ ok: true, id: data.user.id })
}

export const config: Config = { path: '/api/staff' }
