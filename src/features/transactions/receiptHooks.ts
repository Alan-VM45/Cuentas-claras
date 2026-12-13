import { useMutation } from '@tanstack/react-query'
import { receiptService, type ReceiptUploadPhase } from '../../services/receiptService'

export function useUploadReceipt() {
  return useMutation({
    mutationFn: ({ file, onProgress }: {
      file: File
      onProgress: (phase: ReceiptUploadPhase) => void
    }) => receiptService.upload(file, onProgress),
  })
}
