import { z } from 'zod'

export interface SubKitRequestOptions {
  idempotencyKey?: string
  signal?: AbortSignal
  timeoutMs?: number
}

export interface SubKitMutationOptions extends SubKitRequestOptions {
  idempotencyKey: string
}

// SubKit trims the Idempotency-Key header before it checks the key.
export const idempotencyKeySchema = z
  .string()
  .trim()
  .refine((key) => key.length >= 8 && key.length <= 200, {
    message: 'idempotencyKey must have 8 to 200 characters',
  })
