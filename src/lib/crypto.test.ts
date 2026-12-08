import { describe, expect, it } from 'vitest'
import { createVault, unlockVault, saveVault, changePassword } from './crypto'
import type { VaultData } from '../types'

const data: VaultData = { investments: [], contributions: [], valuations: [] }

describe('vault', () => {
  it('abre con clave maestra y con clave de respaldo', async () => {
    const { envelope, recoveryKey } = await createVault('hola-1234', data)
    expect((await unlockVault(envelope, 'hola-1234')).data).toEqual(data)
    expect((await unlockVault(envelope, recoveryKey)).data).toEqual(data)
  })
  it('rechaza clave incorrecta', async () => {
    const { envelope } = await createVault('hola-1234', data)
    await expect(unlockVault(envelope, 'mala')).rejects.toBeTruthy()
  })
  it('guarda cambios y cambia clave', async () => {
    const { envelope, unlocked } = await createVault('a-1234567', data)
    unlocked.data = { ...data, investments: [{ id: 'x', name: 'S&P', color: '#f00' }] }
    const saved = await saveVault(envelope, unlocked)
    const changed = await changePassword(saved, unlocked, 'nueva-1234')
    expect((await unlockVault(changed, 'nueva-1234')).data.investments[0].name).toBe('S&P')
    await expect(unlockVault(changed, 'a-1234567')).rejects.toBeTruthy()
  })
  it('el contenido cifrado no contiene texto plano', async () => {
    const { envelope, unlocked } = await createVault('a-1234567', data)
    unlocked.data = { ...data, investments: [{ id: 'x', name: 'SECRETO', color: '#f00' }] }
    const saved = await saveVault(envelope, unlocked)
    expect(JSON.stringify(saved)).not.toContain('SECRETO')
  })
})
