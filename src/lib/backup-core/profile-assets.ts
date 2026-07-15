import { DRAG_SCRATCH_PANEL_PREFIX } from '@/constants/desktop'
import type {
  DesktopIconConfig,
  DesktopItem,
  DesktopProfile,
  DesktopWallpaperItem,
  ShortcutItem,
} from '@/types/desktop'

import type { DesktopBackupData, WallpaperBackupData } from './types'

type AssetType = 'icon' | 'wallpaper' | 'widget'

export const isBuiltinWallpaper = (item: DesktopWallpaperItem) =>
  item.readonly === true || item.source === 'builtin' || item.origin === 'builtin'

export const rewriteIconAsset = (
  icon: DesktopIconConfig,
  assetIdMap: Map<string, string>,
): DesktopIconConfig => {
  if (icon.source !== 'upload' || !icon.localKey) return { ...icon }
  return { ...icon, localKey: assetIdMap.get(icon.localKey) ?? icon.localKey }
}

const rewriteShortcutAsset = (
  shortcut: ShortcutItem,
  assetIdMap: Map<string, string>,
): ShortcutItem => ({
  ...shortcut,
  icon: rewriteIconAsset(shortcut.icon, assetIdMap),
})

export const rewriteDesktopItemAssets = (
  item: DesktopItem,
  assetIdMap: Map<string, string>,
): DesktopItem => {
  if (item.type === 'widget') {
    return {
      ...item,
      assets: Object.fromEntries(
        Object.entries(item.assets).map(([slot, localKey]) => [
          slot,
          assetIdMap.get(localKey) ?? localKey,
        ]),
      ),
    }
  }
  if (item.type === 'shortcut') return rewriteShortcutAsset(item, assetIdMap)
  return {
    ...item,
    icon: rewriteIconAsset(item.icon, assetIdMap),
    children: item.children.map((child) => rewriteShortcutAsset(child, assetIdMap)),
  }
}

export const rewriteWallpaperAssets = (
  item: DesktopWallpaperItem,
  assetIdMap: Map<string, string>,
): DesktopWallpaperItem => ({
  ...item,
  localKey: item.localKey
    ? assetIdMap.get(item.localKey) ?? item.localKey
    : undefined,
  poster: item.poster
    ? {
        ...item.poster,
        localKey: item.poster.localKey
          ? assetIdMap.get(item.poster.localKey) ?? item.poster.localKey
          : undefined,
      }
    : undefined,
})

const addIconReference = (
  references: Map<string, AssetType>,
  icon: DesktopIconConfig,
) => {
  if (icon.source === 'upload' && icon.localKey) references.set(icon.localKey, 'icon')
}

const addItemReferences = (references: Map<string, AssetType>, item: DesktopItem) => {
  if (item.type === 'widget') {
    Object.values(item.assets).forEach((localKey) => {
      if (localKey) references.set(localKey, 'widget')
    })
    return
  }
  addIconReference(references, item.icon)
  if (item.type === 'folder') {
    item.children.forEach((child) => addIconReference(references, child.icon))
  }
}

/** 收集完整 Profile 当前引用的本地资源。 */
export const collectProfileAssetReferences = (profile: DesktopProfile) => {
  const references = new Map<string, AssetType>()
  profile.searchEngines.forEach((engine) => addIconReference(references, engine.icon))
  profile.panels.forEach((panel) => panel.items.forEach((item) => addItemReferences(references, item)))
  Object.values(profile.wallpaper.items).forEach((item) => {
    if (item.source === 'upload' && item.localKey) references.set(item.localKey, 'wallpaper')
    if (item.poster?.source === 'upload' && item.poster.localKey) {
      references.set(item.poster.localKey, 'wallpaper')
    }
  })
  return references
}

/** 按导出负载收集需要写入备份包的资源。 */
export const collectBackupAssetReferences = (
  desktopData?: DesktopBackupData,
  wallpaperData?: WallpaperBackupData,
) => {
  const references = new Map<string, AssetType>()
  desktopData?.customSearchEngines.forEach((engine) => addIconReference(references, engine.icon))
  desktopData?.panels.forEach((panel) => panel.items.forEach((item) => addItemReferences(references, item)))
  wallpaperData?.customItems.forEach((item) => {
    if (item.source === 'upload' && item.localKey) references.set(item.localKey, 'wallpaper')
    if (item.poster?.source === 'upload' && item.poster.localKey) {
      references.set(item.poster.localKey, 'wallpaper')
    }
  })
  return references
}

/** 从当前 Profile 创建不含壁纸的桌面负载。 */
export const createDesktopBackupData = (profile: DesktopProfile): DesktopBackupData => ({
  name: profile.name,
  grid: { ...profile.grid },
  searchBar: { ...profile.searchBar },
  builtinSearchEngines: profile.searchEngines
    .filter((engine) => engine.readonly)
    .map((engine) => ({ id: engine.id, enabled: engine.enabled })),
  customSearchEngines: profile.searchEngines
    .filter((engine) => !engine.readonly)
    .map((engine) => ({ ...engine, icon: { ...engine.icon } })),
  mask: { ...profile.mask },
  display: { ...profile.display },
  iconStyle: { ...profile.iconStyle },
  panels: profile.panels
    // 拖拽临时页放入项目后会成为正式桌面，但仍保留 scratch ID。
    // 因此只能排除真正为空的临时页，不能仅按 ID 前缀过滤。
    .filter(
      (panel) =>
        !panel.id.startsWith(DRAG_SCRATCH_PANEL_PREFIX) ||
        panel.items.length > 0 ||
        Object.keys(panel.positions).length > 0,
    )
    .map((panel) => ({
      ...panel,
      items: panel.items.map((item) => rewriteDesktopItemAssets(item, new Map())),
      positions: Object.fromEntries(
        Object.entries(panel.positions).map(([id, position]) => [id, { ...position }]),
      ),
    })),
})

/** 从当前 Profile 创建只含自定义壁纸的壁纸负载。 */
export const createWallpaperBackupData = (profile: DesktopProfile): WallpaperBackupData => ({
  customItems: Object.values(profile.wallpaper.items)
    .filter((item) => !isBuiltinWallpaper(item))
    .map((item) => rewriteWallpaperAssets(item, new Map())),
  strategy: {
    ...profile.wallpaper.strategy,
    playlist: profile.wallpaper.strategy.playlist
      ? { ...profile.wallpaper.strategy.playlist, ids: [...profile.wallpaper.strategy.playlist.ids] }
      : undefined,
  },
  defaults: {
    image: { ...profile.wallpaper.defaults.image },
    video: { ...profile.wallpaper.defaults.video },
    web: { ...profile.wallpaper.defaults.web },
  },
})
