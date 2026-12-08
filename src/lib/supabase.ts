import { createClient } from '@supabase/supabase-js'

// Ambos valores son PÚBLICOS por diseño (viajan en el navegador). La seguridad la dan las
// políticas RLS de la base (supabase/schema.sql), no el secreto de estas claves.
// Las variables de entorno, si existen, tienen prioridad.
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://fudeoaiijfqxmnjxnoia.supabase.co'
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || 'sb_publishable_1X1uZKTU5wRmhwS4TT0zDg_KWQauT0P'

/** null si faltan ambos: la app sigue funcionando solo en este dispositivo. */
export const supabase = url && key ? createClient(url, key) : null
