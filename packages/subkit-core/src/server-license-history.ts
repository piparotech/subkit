import { z } from 'zod'

const identifier = z.string().trim().min(1).max(512)

export const serverLicenseHistoryRequestSchema = z
  .object({
    appId: identifier,
    sourceId: identifier,
    limit: z.number().int().min(1).max(100).optional(),
    cursor: z.string().min(1).max(2048).optional(),
  })
  .strict()
export type ServerLicenseHistoryRequest = z.infer<typeof serverLicenseHistoryRequestSchema>

export const serverLicenseHistoryTargetKindSchema = z.enum([
  'source',
  'licensee',
  'pool',
  'allocation',
  'reservation',
])
export type ServerLicenseHistoryTargetKind = z.infer<typeof serverLicenseHistoryTargetKindSchema>

export const serverLicenseHistoryActorKindSchema = z.enum([
  'server_api_key',
  'console_user',
  'system',
])
export type ServerLicenseHistoryActorKind = z.infer<typeof serverLicenseHistoryActorKindSchema>

export const serverLicenseHistoryResponseSchema = z
  .object({
    appId: identifier,
    accessSourceId: identifier,
    items: z.array(
      z
        .object({
          id: identifier,
          action: z.string().min(1),
          target: z.object({ kind: serverLicenseHistoryTargetKindSchema, id: identifier }).strict(),
          reason: z.string().nullable(),
          actorKind: serverLicenseHistoryActorKindSchema,
          operatorDisplayName: z.string().min(1).nullable(),
          createdAt: z.iso.datetime(),
        })
        .strict(),
    ),
    nextCursor: z.string().min(1).max(2048).nullable(),
  })
  .strict()
export type ServerLicenseHistoryResponse = z.infer<typeof serverLicenseHistoryResponseSchema>
export type ServerLicenseHistoryEntry = ServerLicenseHistoryResponse['items'][number]
