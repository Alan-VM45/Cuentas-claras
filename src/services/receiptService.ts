import type { Receipt } from '../types'
import { isDemoMode, rejectDemoWrite } from './demoModeService'

export type ReceiptUploadPhase = 'compressing' | 'uploading'

const MAX_FILE_SIZE = 10 * 1024 * 1024
const MAX_IMAGE_SIDE = 1600

function assertSupportedFile(file: File): void {
  if (file.size === 0) {
    throw new Error('El archivo está vacío.')
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new Error('El archivo supera el límite de 10 MB.')
  }
  if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
    throw new Error('Formato no compatible. Adjuntá una imagen o un archivo PDF.')
  }
}

async function compressImage(file: File): Promise<File> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('No se pudo abrir la imagen para comprimirla.')
  }

  try {
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No se pudo preparar la imagen para comprimirla.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error('No se pudo comprimir la imagen.')),
        'image/jpeg',
        0.8,
      )
    })
    if (blob.size > MAX_FILE_SIZE) throw new Error('La imagen comprimida supera el límite de 10 MB.')
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'comprobante'
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
  } finally {
    bitmap.close()
  }
}

interface CloudinaryUploadResponse {
  secure_url?: unknown
  public_id?: unknown
  error?: unknown
}

export const receiptService = {
  async upload(
    file: File,
    onProgress?: (phase: ReceiptUploadPhase) => void,
  ): Promise<Receipt> {
    if (isDemoMode()) rejectDemoWrite()
    assertSupportedFile(file)
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET
    if (!cloudName || !uploadPreset) {
      throw new Error('Falta configurar Cloudinary. Revisá las variables VITE_CLOUDINARY_*.')
    }

    onProgress?.('compressing')
    const uploadFile = file.type.startsWith('image/') ? await compressImage(file) : file
    onProgress?.('uploading')

    const formData = new FormData()
    formData.append('file', uploadFile)
    formData.append('upload_preset', uploadPreset)

    let response: Response
    try {
      response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/auto/upload`, {
        method: 'POST',
        body: formData,
      })
    } catch {
      throw new Error('No se pudo conectar con Cloudinary. Revisá tu conexión e intentá nuevamente.')
    }

    let responseBody: unknown
    try {
      responseBody = await response.json()
    } catch {
      throw new Error('Cloudinary devolvió una respuesta inválida.')
    }
    if (!responseBody || typeof responseBody !== 'object') {
      throw new Error('Cloudinary devolvió una respuesta inválida.')
    }
    const result = responseBody as CloudinaryUploadResponse
    if (!response.ok) {
      const error = result.error
      const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message
        : null
      throw new Error(message
        ? `Cloudinary: ${message}`
        : 'Cloudinary no pudo subir el comprobante. Verificá el preset y volvé a intentar.')
    }
    if (
      typeof result.secure_url !== 'string'
      || !result.secure_url.startsWith('https://')
      || typeof result.public_id !== 'string'
      || !result.public_id
    ) {
      throw new Error('Cloudinary no devolvió los datos esperados del comprobante.')
    }

    return {
      url: result.secure_url,
      publicId: result.public_id,
      type: file.type === 'application/pdf' ? 'pdf' : 'image',
      name: file.name.slice(0, 512),
    }
  },
}
