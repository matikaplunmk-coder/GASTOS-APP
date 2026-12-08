import type { VaultData } from '../types'

/**
 * Cifrado de ahorros/inversiones.
 * - Una clave de datos aleatoria (DEK, AES-256-GCM) cifra el contenido.
 * - La DEK se guarda "envuelta" dos veces: con la clave maestra (PBKDF2) y
 *   con la clave de respaldo. Cualquiera de las dos la recupera.
 * - Nada de esto sale del dispositivo sin cifrar.
 */
export interface VaultEnvelope {
  v: 1
  pw: Wrapped
  rec: Wrapped
  iv: string
  ct: string
}
interface Wrapped {
  salt: string
  iv: string
  wrapped: string
}

const ITER = 310_000
const enc = new TextEncoder()
const dec = new TextDecoder()

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (const b of u) s += String.fromCharCode(b)
  return btoa(s)
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n))

async function deriveKek(secret: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: ITER, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function wrap(dekRaw: Uint8Array, secret: string): Promise<Wrapped> {
  const salt = rand(16)
  const iv = rand(12)
  const kek = await deriveKek(secret, salt)
  const w = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, dekRaw as BufferSource)
  return { salt: b64(salt), iv: b64(iv), wrapped: b64(w) }
}

async function unwrap(w: Wrapped, secret: string): Promise<Uint8Array> {
  const kek = await deriveKek(secret, unb64(w.salt))
  const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) as BufferSource }, kek, unb64(w.wrapped) as BufferSource)
  return new Uint8Array(raw)
}

const importDek = (raw: Uint8Array) =>
  crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt'])

async function encryptData(dekRaw: Uint8Array, data: VaultData) {
  const iv = rand(12)
  const key = await importDek(dekRaw)
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data)))
  return { iv: b64(iv), ct: b64(ct) }
}

export function newRecoveryKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = rand(20)
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length])
  return chars.join('').replace(/(.{4})(?=.)/g, '$1-')
}

export interface Unlocked {
  data: VaultData
  dekRaw: Uint8Array
}

export async function createVault(password: string, data: VaultData) {
  const dekRaw = rand(32)
  const recoveryKey = newRecoveryKey()
  const [pw, rec, body] = await Promise.all([wrap(dekRaw, password), wrap(dekRaw, recoveryKey), encryptData(dekRaw, data)])
  const envelope: VaultEnvelope = { v: 1, pw, rec, ...body }
  return { envelope, recoveryKey, unlocked: { data, dekRaw } as Unlocked }
}

export async function unlockVault(env: VaultEnvelope, secret: string): Promise<Unlocked> {
  let dekRaw: Uint8Array
  try {
    dekRaw = await unwrap(env.pw, secret)
  } catch {
    dekRaw = await unwrap(env.rec, secret.trim().toUpperCase())
  }
  const key = await importDek(dekRaw)
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) as BufferSource }, key, unb64(env.ct) as BufferSource)
  return { data: JSON.parse(dec.decode(pt)) as VaultData, dekRaw }
}

export async function saveVault(env: VaultEnvelope, u: Unlocked): Promise<VaultEnvelope> {
  return { ...env, ...(await encryptData(u.dekRaw, u.data)) }
}

export async function changePassword(env: VaultEnvelope, u: Unlocked, newPassword: string): Promise<VaultEnvelope> {
  return { ...env, pw: await wrap(u.dekRaw, newPassword) }
}

/** Re-lee el contenido con la clave de datos ya conocida (cuando el otro dispositivo guarda cambios). */
export async function openWithDek(env: VaultEnvelope, dekRaw: Uint8Array): Promise<VaultData> {
  const key = await importDek(dekRaw)
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) as BufferSource }, key, unb64(env.ct) as BufferSource)
  return JSON.parse(dec.decode(pt)) as VaultData
}
