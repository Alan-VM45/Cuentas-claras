const pinStorageKey = 'cuentas-claras-pin'
const pinIterations = 120_000
const pinLength = 256

interface StoredPin {
  salt: string
  hash: string
  iterations: number
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function hexToBytes(value: string): Uint8Array<ArrayBuffer> {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) throw new Error('La configuración del PIN está dañada.')
  const bytes = new Uint8Array(new ArrayBuffer(value.length / 2))
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16)
  }
  return bytes
}

async function hashPin(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array<ArrayBuffer>> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Este navegador no permite guardar el PIN de forma segura. Usá HTTPS o un navegador actualizado.')
  }
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    pinLength,
  )
  return new Uint8Array(bits)
}

function readStoredPin(): StoredPin | null {
  const stored = localStorage.getItem(pinStorageKey)
  if (!stored) return null
  try {
    const value: unknown = JSON.parse(stored)
    if (
      !value
      || typeof value !== 'object'
      || !('salt' in value)
      || typeof value.salt !== 'string'
      || !('hash' in value)
      || typeof value.hash !== 'string'
      || !('iterations' in value)
      || typeof value.iterations !== 'number'
      || !Number.isInteger(value.iterations)
      || value.iterations < 1
    ) {
      throw new Error('La configuración del PIN está dañada.')
    }
    return { salt: value.salt, hash: value.hash, iterations: value.iterations }
  } catch (error) {
    if (error instanceof Error && error.message === 'La configuración del PIN está dañada.') throw error
    throw new Error('No se pudo leer la configuración del PIN.')
  }
}

export const pinService = {
  isConfigured(): boolean {
    return localStorage.getItem(pinStorageKey) !== null
  },

  async set(pin: string): Promise<void> {
    if (!/^\d{4}$/.test(pin)) throw new Error('El PIN debe tener exactamente 4 dígitos.')
    if (!globalThis.crypto?.getRandomValues || !globalThis.crypto?.subtle) {
      throw new Error('Este navegador no permite guardar el PIN de forma segura. Usá HTTPS o un navegador actualizado.')
    }
    const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)))
    const hash = await hashPin(pin, salt, pinIterations)
    const stored: StoredPin = { salt: bytesToHex(salt), hash: bytesToHex(hash), iterations: pinIterations }
    localStorage.setItem(pinStorageKey, JSON.stringify(stored))
  },

  async verify(pin: string): Promise<boolean> {
    if (!/^\d{4}$/.test(pin)) return false
    const stored = readStoredPin()
    if (!stored) return true
    const actual = await hashPin(pin, hexToBytes(stored.salt), stored.iterations)
    const expected = hexToBytes(stored.hash)
    if (actual.length !== expected.length) return false
    let difference = 0
    for (let index = 0; index < actual.length; index += 1) difference |= actual[index] ^ expected[index]
    return difference === 0
  },

  clear(): void {
    localStorage.removeItem(pinStorageKey)
  },
}
