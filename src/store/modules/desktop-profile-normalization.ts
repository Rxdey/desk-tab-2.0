import {
  createDefaultProfile,
  DEFAULT_PROFILE_ID,
  DEFAULT_SEARCH_BAR_CONFIG,
  DEFAULT_WALLPAPER_CONFIG,
} from '@/constants/desktop'
import type {
  DesktopProfile,
  DesktopWallpaperConfig,
  DesktopWallpaperKind,
  SearchEngineItem,
} from '@/types/desktop'

export const isValidSearchEngineUrl = (url: string) =>
  url.trim().includes('%s')

export const getEnabledSearchEngines = (engines: SearchEngineItem[]) =>
  engines.filter((engine) => engine.enabled)

export const getFallbackSearchEngineId = (engines: SearchEngineItem[]) =>
  getEnabledSearchEngines(engines)[0]?.id ??
  engines[0]?.id ??
  DEFAULT_SEARCH_BAR_CONFIG.engineId

export const normalizeSearchEngineProfile = (
  profile: DesktopProfile,
  searchEngines: SearchEngineItem[],
): DesktopProfile => {
  const fallbackEngineId = getFallbackSearchEngineId(searchEngines)
  const current = searchEngines.find(
    (engine) => engine.id === profile.searchBar.engineId,
  )
  return {
    ...profile,
    searchBar: {
      ...profile.searchBar,
      engineId: current?.enabled ? current.id : fallbackEngineId,
    },
    searchEngines,
    updatedAt: Date.now(),
  }
}

export const cloneDefaultWallpaperDefaults = <K extends DesktopWallpaperKind>(
  kind: K,
) => ({ ...DEFAULT_WALLPAPER_CONFIG.defaults[kind] })

export const getWallpaperPlaylist = (wallpaper: DesktopWallpaperConfig) =>
  wallpaper.strategy.playlist ?? {
    ids: [],
    switchMode: 'manual' as const,
    intervalMs: 5 * 60 * 1000,
  }

export const normalizePersistedProfile = (
  profile: DesktopProfile,
): DesktopProfile => {
  const defaults = createDefaultProfile()
  const wallpaper = profile.wallpaper ?? defaults.wallpaper
  if (profile.schemaVersion !== defaults.schemaVersion) {
    console.warn('桌面档案版本不兼容，已恢复默认数据', {
      currentVersion: profile.schemaVersion,
      expectedVersion: defaults.schemaVersion,
    })
    return defaults
  }
  return {
    ...defaults,
    ...profile,
    id: profile.id || DEFAULT_PROFILE_ID,
    grid: {
      ...defaults.grid,
      ...profile.grid,
      labelGap: profile.grid?.labelGap ?? defaults.grid.labelGap,
    },
    searchBar: { ...defaults.searchBar, ...profile.searchBar },
    searchEngines: profile.searchEngines?.length
      ? profile.searchEngines
      : defaults.searchEngines,
    mask: { ...defaults.mask, ...profile.mask },
    display: { ...defaults.display, ...profile.display },
    wallpaper: {
      ...defaults.wallpaper,
      ...wallpaper,
      items: { ...defaults.wallpaper.items, ...(wallpaper.items ?? {}) },
      strategy: {
        ...defaults.wallpaper.strategy,
        ...(wallpaper.strategy ?? {}),
        playlist: {
          ...getWallpaperPlaylist(defaults.wallpaper),
          ...(wallpaper.strategy?.playlist ?? {}),
        },
      },
      defaults: {
        image: {
          ...defaults.wallpaper.defaults.image,
          ...(wallpaper.defaults?.image ?? {}),
        },
        video: {
          ...defaults.wallpaper.defaults.video,
          ...(wallpaper.defaults?.video ?? {}),
        },
        web: {
          ...defaults.wallpaper.defaults.web,
          ...(wallpaper.defaults?.web ?? {}),
        },
      },
    },
    iconStyle: { ...defaults.iconStyle, ...profile.iconStyle },
    panels: profile.panels?.length ? profile.panels : defaults.panels,
  }
}
