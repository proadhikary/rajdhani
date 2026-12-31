export type Role = 'admin' | 'cashier' | 'handler'
export type OrderStatus = 'queued' | 'preparing' | 'ready' | 'served' | 'cancelled'

export interface Order {
  id: number
  order_no: number
  status: OrderStatus
  business_date: string
  created_by: string | null
  created_at: string
  preparing_at: string | null
  ready_at: string | null
  served_at: string | null
  cancelled_at: string | null
  called_at: string | null
  call_count: number
  updated_at: string
}

export interface Profile {
  id: string
  name: string
  phone: string
  role: Role
  active: boolean
  created_at: string
}

export interface Settings {
  id: 1
  store_name: string
  tagline: string
  ticker: string
  announce_enabled: boolean
  announce_template: string
  announce_lang: string
  announce_repeat: number
  ready_display_minutes: number
  quick_buttons: number
  voice_engine: 'sarvam' | 'browser'
  announce_hindi: boolean
  announce_template_hi: string
  sarvam_speaker_en: string
  sarvam_speaker_hi: string
  sarvam_model: string
  sarvam_pace: number
  day_reset_hour: number
  day_started_at: string | null
  updated_at: string
}

export interface Ad {
  id: number
  kind: 'image' | 'video' | 'text'
  title: string
  body: string
  media_url: string | null
  duration_s: number
  sort: number
  active: boolean
  starts_at: string | null
  ends_at: string | null
  /** Cover the whole TV every N minutes; 0 = never. */
  fullscreen_every_min: number
  /** Changes when an admin presses "Show full screen now". */
  fullscreen_at: string | null
  /** Also shown in the small rotating slot. */
  in_rotation: boolean
  created_at: string
}

export const LIVE_STATUSES: OrderStatus[] = ['queued', 'preparing', 'ready']

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  store_name: 'Rajdhani',
  tagline: 'Chatkare Food · IIT Delhi',
  ticker: 'Please collect your order from the counter when your number appears under READY.',
  announce_enabled: true,
  announce_template: 'Order number {n}, your order is ready. Please collect from the counter.',
  announce_lang: 'en-IN',
  announce_repeat: 1,
  ready_display_minutes: 20,
  quick_buttons: 8,
  voice_engine: 'sarvam',
  announce_hindi: true,
  announce_template_hi: 'ऑर्डर नंबर {n}, आपका ऑर्डर तैयार है। कृपया काउंटर से ले लें।',
  sarvam_speaker_en: 'ritu_hi_ads_informal',
  sarvam_speaker_hi: 'ritu_hi_ads_informal',
  sarvam_model: 'bulbul:v4-flash',
  day_reset_hour: 3,
  day_started_at: null,
  sarvam_pace: 1,
  updated_at: '',
}

export const ROLE_HOME: Record<Role, string> = {
  admin: '/admin',
  cashier: '/cashier',
  handler: '/handler',
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  cashier: 'Cashier',
  handler: 'Food Handler',
}
