import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** null si faltan las variables: la app sigue funcionando solo en este dispositivo. */
export const supabase = url && key ? createClient(url, key) : null
