import type {
  DesktopImageWallpaper,
  DesktopImageWallpaperTuning,
  DesktopWallpaperConfig,
  DesktopWallpaperItem,
  DesktopWallpaperKind,
  DesktopWebWallpaper,
  DesktopWebWallpaperTuning,
  DesktopVideoWallpaper,
  DesktopVideoWallpaperTuning,
} from '@/types/desktop'

type WallpaperByKind = {
  image: DesktopImageWallpaper
  video: DesktopVideoWallpaper
  web: DesktopWebWallpaper
}

type WallpaperTuningByKind = {
  image: Required<DesktopImageWallpaperTuning>
  video: Required<DesktopVideoWallpaperTuning>
  web: Required<DesktopWebWallpaperTuning>
}

const mergeDefined = <T extends Record<string, unknown>>(
  base: T,
  override?: Partial<T>,
): T => {
  const next: Record<string, unknown> = { ...base }

  if (!override) return next as T

  Object.entries(override).forEach(([key, value]) => {
    if (value !== undefined) next[key] = value
  })

  return next as T
}

export function resolveWallpaperTuning(
  defaults: DesktopWallpaperConfig['defaults'],
  item: DesktopImageWallpaper,
): Required<DesktopImageWallpaperTuning>
export function resolveWallpaperTuning(
  defaults: DesktopWallpaperConfig['defaults'],
  item: DesktopVideoWallpaper,
): Required<DesktopVideoWallpaperTuning>
export function resolveWallpaperTuning(
  defaults: DesktopWallpaperConfig['defaults'],
  item: DesktopWebWallpaper,
): Required<DesktopWebWallpaperTuning>
/** 根据全局默认参数和单壁纸覆盖参数，计算最终生效的壁纸参数。 */
export function resolveWallpaperTuning<K extends DesktopWallpaperKind>(
  defaults: DesktopWallpaperConfig['defaults'],
  item: WallpaperByKind[K],
): WallpaperTuningByKind[K] {
  return mergeDefined(
    defaults[item.kind] as WallpaperTuningByKind[K],
    item.tuning as Partial<WallpaperTuningByKind[K]> | undefined,
  )
}

/** 获取当前生效壁纸。 */
export const getActiveWallpaperItem = (
  wallpaper: DesktopWallpaperConfig,
): DesktopWallpaperItem | null => {
  const activeId = wallpaper.strategy.activeId
  if (!activeId) return null

  return wallpaper.items[activeId] ?? null
}
