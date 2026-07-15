import { z } from 'zod'

import { DESKTOP_PROFILE_SCHEMA_VERSION } from '@/constants/desktop'
import type { JsonValue } from '@/types/desktop'

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
)

const iconSchema = z.object({
  source: z.enum(['text', 'favicon', 'url', 'upload', 'iconify']),
  value: z.string(),
  localKey: z.string().optional(),
  color: z.string().optional(),
  background: z.string().optional(),
  radius: z.number().finite().optional(),
  padding: z.number().finite().optional(),
  innerRadius: z.number().finite().optional(),
  shadow: z.boolean().optional(),
}).superRefine((icon, context) => {
  if (icon.source === 'upload' && !icon.localKey) {
    context.addIssue({ code: 'custom', message: '上传图标缺少本地资源引用' })
  }
})

const appearanceSchema = z.object({
  background: z.string().optional(),
  labelColor: z.string().optional(),
  opacity: z.number().finite().optional(),
  radius: z.number().finite().optional(),
  radiusRatio: z.number().finite().min(0).max(0.5).optional(),
  sizeRatio: z.number().finite().min(0.01).max(1).optional(),
  verticalAlign: z.number().finite().min(0).max(1).optional(),
  showLabel: z.boolean().optional(),
}).optional()

const baseItemSchema = {
  id: z.string().min(1),
  title: z.string(),
  description: z.string().optional(),
  sort: z.number().finite().optional(),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
}

const shortcutSchema = z.object({
  ...baseItemSchema,
  type: z.literal('shortcut'),
  href: z.string(),
  icon: iconSchema,
  appearance: appearanceSchema,
})

const folderSchema = z.object({
  ...baseItemSchema,
  type: z.literal('folder'),
  children: z.array(shortcutSchema),
  icon: iconSchema,
  appearance: appearanceSchema,
})

const widgetSchema = z.object({
  ...baseItemSchema,
  type: z.literal('widget'),
  widgetId: z.string(),
  widgetVersion: z.number().int().positive(),
  instanceId: z.string(),
  settings: z.record(z.string(), jsonValueSchema),
  assets: z.record(z.string(), z.string()),
  appearance: appearanceSchema,
})

const positionSchema = z.object({
  id: z.string().min(1),
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  spanX: z.number().int().positive(),
  spanY: z.number().int().positive(),
})

const panelSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  items: z.array(z.discriminatedUnion('type', [shortcutSchema, folderSchema, widgetSchema])),
  positions: z.record(z.string(), positionSchema),
})

const gridSchema = z.object({
  column: z.number().int().positive(),
  row: z.number().int().positive(),
  pageWidth: z.number().positive(),
  searchGap: z.number().finite(),
  iconSizeRatio: z.number().positive(),
  iconVerticalAlign: z.number().finite(),
  labelHeight: z.number().nonnegative(),
  labelGap: z.number().nonnegative(),
  showLabel: z.boolean(),
})

const searchBarSchema = z.object({
  visible: z.boolean(),
  topVh: z.number().finite(),
  width: z.number().positive(),
  height: z.number().positive(),
  radius: z.number().nonnegative(),
  engineId: z.string(),
})

const searchEngineSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  url: z.string(),
  icon: iconSchema,
  enabled: z.boolean(),
  readonly: z.boolean().optional(),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
})

const maskSchema = z.object({
  opacity: z.number().finite(),
  type: z.enum(['normal', 'radial-gradient']),
  radialSize: z.enum(['farthest-side', 'closest-side', 'farthest-corner', 'closest-corner']),
})

const iconStyleSchema = z.object({
  radiusRatio: z.number().finite(),
  opacity: z.number().finite(),
  invertLabelColor: z.boolean(),
})

const displaySchema = z.object({
  immersiveMode: z.boolean(),
})

const imageTuningSchema = z.object({
  fit: z.enum(['cover', 'contain', 'fill']).optional(),
  position: z.enum(['center', 'top', 'bottom', 'left', 'right']).optional(),
  repeat: z.enum(['no-repeat', 'repeat', 'repeat-x', 'repeat-y']).optional(),
  blur: z.number().finite().optional(),
  background: z.string().optional(),
})

const videoTuningSchema = z.object({
  fit: z.enum(['cover', 'contain', 'fill']).optional(),
  zoom: z.number().finite().optional(),
  blur: z.number().finite().optional(),
  muted: z.boolean().optional(),
  loop: z.boolean().optional(),
  volume: z.number().finite().optional(),
  playbackRate: z.number().finite().optional(),
})

const webTuningSchema = z.object({
  zoom: z.number().finite().optional(),
  allowAudio: z.boolean().optional(),
  allowInteraction: z.boolean().optional(),
  sandbox: z.enum(['restricted', 'relaxed']).optional(),
})

const wallpaperBaseSchema = {
  id: z.string().min(1),
  name: z.string(),
  source: z.enum(['builtin', 'url', 'upload']),
  url: z.string().optional(),
  localKey: z.string().optional(),
  poster: z.object({
    source: z.enum(['upload', 'url']),
    localKey: z.string().optional(),
    url: z.string().optional(),
  }).optional(),
  origin: z.enum(['builtin', 'custom', 'online']).optional(),
  readonly: z.boolean().optional(),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
}

const wallpaperItemSchema = z.discriminatedUnion('kind', [
  z.object({ ...wallpaperBaseSchema, kind: z.literal('image'), tuning: imageTuningSchema.optional() }),
  z.object({ ...wallpaperBaseSchema, kind: z.literal('video'), tuning: videoTuningSchema.optional() }),
  z.object({
    ...wallpaperBaseSchema,
    kind: z.literal('web'),
    source: z.literal('url'),
    tuning: webTuningSchema.optional(),
  }),
]).superRefine((item, context) => {
  if (item.source === 'upload' && !item.localKey) {
    context.addIssue({ code: 'custom', message: '上传壁纸缺少本地资源引用' })
  }
  if (item.poster?.source === 'upload' && !item.poster.localKey) {
    context.addIssue({ code: 'custom', message: '上传封面缺少本地资源引用' })
  }
  if (item.source === 'builtin' || item.origin === 'builtin' || item.readonly) {
    context.addIssue({ code: 'custom', message: '自定义壁纸负载不能包含内置壁纸' })
  }
})

const wallpaperStrategySchema = z.object({
  activeId: z.string().nullable(),
  mode: z.enum(['single', 'playlist']),
  playlist: z.object({
    ids: z.array(z.string()),
    switchMode: z.enum(['manual', 'interval', 'randomOnOpen']),
    intervalMs: z.number().finite().optional(),
  }).optional(),
})

export const desktopBackupDataSchema = z.object({
  name: z.string(),
  grid: gridSchema,
  searchBar: searchBarSchema,
  builtinSearchEngines: z.array(z.object({ id: z.string(), enabled: z.boolean() })),
  customSearchEngines: z.array(searchEngineSchema),
  mask: maskSchema,
  display: displaySchema.default({ immersiveMode: false }),
  iconStyle: iconStyleSchema,
  panels: z.array(panelSchema).min(1),
})

export const wallpaperBackupDataSchema = z.object({
  customItems: z.array(wallpaperItemSchema),
  strategy: wallpaperStrategySchema,
  defaults: z.object({
    image: imageTuningSchema.required(),
    video: videoTuningSchema.required(),
    web: webTuningSchema.required(),
  }),
})

const payloadEntrySchema = z.object({
  kind: z.enum(['desktop', 'wallpaper']),
  path: z.enum(['data/desktop.json', 'data/wallpaper.json']),
  size: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[a-f\d]{64}$/),
})

const assetEntrySchema = z.object({
  sourceId: z.string().min(1),
  sha256: z.string().regex(/^[a-f\d]{64}$/),
  type: z.enum(['icon', 'wallpaper', 'widget']),
  name: z.string(),
  mimeType: z.string(),
  size: z.number().int().nonnegative(),
  path: z.string().regex(/^objects\/[a-f\d]{64}$/),
})

export const backupManifestSchema = z.object({
  format: z.literal('desktab-backup'),
  formatVersion: z.literal(2),
  profileSchemaVersion: z.literal(DESKTOP_PROFILE_SCHEMA_VERSION),
  packageId: z.string().min(1),
  scope: z.enum(['desktop', 'wallpaper', 'full']),
  exportedAt: z.number().finite(),
  payloads: z.array(payloadEntrySchema).min(1).max(2),
  assets: z.array(assetEntrySchema),
})
