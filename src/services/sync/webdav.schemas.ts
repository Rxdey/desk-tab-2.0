import { z } from 'zod'

export const syncHeadSchema = z.object({
  protocolVersion: z.literal(2),
  channel: z.enum(['desktop', 'wallpaper']),
  snapshotId: z.string().min(1),
  parentSnapshotId: z.string().nullable(),
  revision: z.number().int().nonnegative(),
  payloadHash: z.string().regex(/^[a-f0-9]{64}$/i),
  deviceId: z.string().min(1),
  createdAt: z.number(),
})

export const syncSnapshotSchema = z.object({
  protocolVersion: z.literal(2),
  channel: z.enum(['desktop', 'wallpaper']),
  payloadHash: z.string().regex(/^[a-f0-9]{64}$/i),
  payload: z.unknown(),
  assets: z.array(z.object({
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
    type: z.enum(['icon', 'wallpaper', 'widget']),
    name: z.string(),
    mimeType: z.string(),
    size: z.number().int().nonnegative(),
  })),
})
