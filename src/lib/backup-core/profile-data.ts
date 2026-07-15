import { getHiddenPositionIds } from '@/lib/desktop-core'
import type {
  DesktopItem,
  DesktopPanel,
  DesktopProfile,
  DesktopWallpaperItem,
  SearchEngineItem,
} from '@/types/desktop'

import {
  isBuiltinWallpaper,
  rewriteDesktopItemAssets,
  rewriteIconAsset,
  rewriteWallpaperAssets,
} from './profile-assets'
import type {
  BackupImportMode,
  DesktopBackupData,
  ImportSummary,
  WallpaperBackupData,
} from './types'

type BuildImportedProfileParams = {
  /** 当前本地档案。 */
  currentProfile: DesktopProfile
  /** 导入方式。 */
  mode: BackupImportMode
  /** 已解析桌面负载。 */
  desktopData?: DesktopBackupData
  /** 已解析壁纸负载。 */
  wallpaperData?: WallpaperBackupData
  /** 原 localKey 到新本地资源 ID 的映射。 */
  assetIdMap: Map<string, string>
  /** 导入资源原 localKey 到哈希的映射。 */
  importedAssetHashes: Map<string, string>
  /** 当前本地资源 ID 到哈希的映射。 */
  currentAssetHashes: Map<string, string>
}

const createId = (prefix: string) => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`
}

const mergeBuiltinSearchEngines = (
  current: SearchEngineItem[],
  data: DesktopBackupData,
) => {
  const preferenceMap = new Map(data.builtinSearchEngines.map((item) => [item.id, item.enabled]))
  return current
    .filter((engine) => engine.readonly)
    .map((engine) => ({ ...engine, enabled: preferenceMap.get(engine.id) ?? engine.enabled }))
}

const prepareReplacementSearchEngines = (
  current: SearchEngineItem[],
  data: DesktopBackupData,
  assetIdMap: Map<string, string>,
) => {
  const builtinEngines = mergeBuiltinSearchEngines(current, data)
  const usedIds = new Set(builtinEngines.map((engine) => engine.id))
  const idMap = new Map<string, string>()
  const customEngines = data.customSearchEngines.map((engine) => {
    const nextId = usedIds.has(engine.id) ? createId('search') : engine.id
    usedIds.add(nextId)
    idMap.set(engine.id, nextId)
    return { ...engine, id: nextId, readonly: false, icon: rewriteIconAsset(engine.icon, assetIdMap) }
  })
  return { engines: [...builtinEngines, ...customEngines], idMap }
}

const clonePanelForMerge = (
  panel: DesktopPanel,
  assetIdMap: Map<string, string>,
): DesktopPanel => {
  const panelId = createId('panel')
  const itemIdMap = new Map<string, string>()
  panel.items.forEach((item) => itemIdMap.set(item.id, createId(item.type)))
  const items = panel.items.map((item): DesktopItem => {
    const nextId = itemIdMap.get(item.id)!
    const rewritten = rewriteDesktopItemAssets(item, assetIdMap)
    if (rewritten.type === 'widget') {
      return { ...rewritten, id: nextId, instanceId: createId('widget-instance') }
    }
    if (rewritten.type !== 'folder') return { ...rewritten, id: nextId }
    return {
      ...rewritten,
      id: nextId,
      children: rewritten.children.map((child) => ({ ...child, id: createId('shortcut') })),
    }
  })
  const positions = Object.fromEntries(
    Object.entries(panel.positions).map(([itemId, position]) => {
      const nextId = itemIdMap.get(itemId)!
      return [nextId, { ...position, id: nextId }]
    }),
  )
  return { id: panelId, name: `${panel.name}（导入）`, items, positions }
}

const normalizeUrl = (value?: string) => value?.trim() ?? ''

const mergeDesktopData = (
  current: DesktopProfile,
  data: DesktopBackupData,
  assetIdMap: Map<string, string>,
) => {
  const existingUrls = new Set(
    current.searchEngines.filter((engine) => !engine.readonly).map((engine) => normalizeUrl(engine.url)),
  )
  const existingIds = new Set(current.searchEngines.map((engine) => engine.id))
  let skippedCount = 0
  const addedEngines: SearchEngineItem[] = []
  data.customSearchEngines.forEach((engine) => {
    const url = normalizeUrl(engine.url)
    if (existingUrls.has(url)) {
      skippedCount += 1
      return
    }
    const id = existingIds.has(engine.id) ? createId('search') : engine.id
    existingIds.add(id)
    existingUrls.add(url)
    addedEngines.push({ ...engine, id, readonly: false, icon: rewriteIconAsset(engine.icon, assetIdMap) })
  })
  const panels = data.panels.map((panel) => clonePanelForMerge(panel, assetIdMap))
  const hiddenItemCount = panels.reduce(
    (count, panel) => count + getHiddenPositionIds(panel.positions, current.grid).length,
    0,
  )
  return {
    profile: {
      ...current,
      searchEngines: [...current.searchEngines, ...addedEngines],
      panels: [...current.panels, ...panels],
      updatedAt: Date.now(),
    },
    addedPanelCount: panels.length,
    addedSearchEngineCount: addedEngines.length,
    hiddenItemCount,
    skippedCount,
  }
}

const replaceDesktopData = (
  current: DesktopProfile,
  data: DesktopBackupData,
  assetIdMap: Map<string, string>,
) => {
  const { engines, idMap } = prepareReplacementSearchEngines(current.searchEngines, data, assetIdMap)
  const panels = data.panels.map((panel) => ({
    ...panel,
    items: panel.items.map((item) => rewriteDesktopItemAssets(item, assetIdMap)),
    positions: Object.fromEntries(
      Object.entries(panel.positions).map(([id, position]) => [id, { ...position, id }]),
    ),
  }))
  const requestedEngineId = idMap.get(data.searchBar.engineId) ?? data.searchBar.engineId
  const fallbackEngineId = engines.find((engine) => engine.enabled)?.id ?? engines[0]?.id ?? ''
  return {
    ...current,
    name: data.name,
    grid: { ...data.grid },
    searchBar: {
      ...data.searchBar,
      engineId: engines.some((engine) => engine.id === requestedEngineId)
        ? requestedEngineId
        : fallbackEngineId,
    },
    searchEngines: engines,
    mask: { ...data.mask },
    display: { ...data.display },
    iconStyle: { ...data.iconStyle },
    panels,
    updatedAt: Date.now(),
  }
}

const getWallpaperDedupeKey = (
  item: DesktopWallpaperItem,
  assetHashes: Map<string, string>,
) => {
  if (item.source === 'upload' && item.localKey) {
    const hash = assetHashes.get(item.localKey)
    return hash ? `${item.kind}:upload:${hash}` : ''
  }
  return item.url ? `${item.kind}:url:${normalizeUrl(item.url)}` : ''
}

const remapWallpaperStrategyIds = (
  data: WallpaperBackupData,
  idMap: Map<string, string>,
  validIds: Set<string>,
  fallbackId: string | null,
) => {
  const activeId = data.strategy.activeId
    ? idMap.get(data.strategy.activeId) ?? data.strategy.activeId
    : null
  const playlist = data.strategy.playlist
  return {
    ...data.strategy,
    activeId: activeId && validIds.has(activeId) ? activeId : fallbackId,
    playlist: playlist
      ? {
          ...playlist,
          ids: playlist.ids
            .map((id) => idMap.get(id) ?? id)
            .filter((id) => validIds.has(id)),
        }
      : undefined,
  }
}

const replaceWallpaperData = (
  current: DesktopProfile,
  data: WallpaperBackupData,
  assetIdMap: Map<string, string>,
) => {
  const builtinItems = Object.values(current.wallpaper.items).filter(isBuiltinWallpaper)
  const usedIds = new Set(builtinItems.map((item) => item.id))
  const idMap = new Map<string, string>()
  const customItems = data.customItems.map((item) => {
    const nextId = usedIds.has(item.id) ? createId('wallpaper') : item.id
    usedIds.add(nextId)
    idMap.set(item.id, nextId)
    return { ...rewriteWallpaperAssets(item, assetIdMap), id: nextId, readonly: false }
  })
  const items = Object.fromEntries([...builtinItems, ...customItems].map((item) => [item.id, item]))
  const validIds = new Set(Object.keys(items))
  const fallbackId = current.wallpaper.strategy.activeId && validIds.has(current.wallpaper.strategy.activeId)
    ? current.wallpaper.strategy.activeId
    : builtinItems[0]?.id ?? null
  return {
    profile: {
      ...current,
      wallpaper: {
        items,
        defaults: {
          image: { ...data.defaults.image },
          video: { ...data.defaults.video },
          web: { ...data.defaults.web },
        },
        strategy: remapWallpaperStrategyIds(data, idMap, validIds, fallbackId),
      },
      updatedAt: Date.now(),
    },
    addedWallpaperCount: customItems.length,
    skippedCount: 0,
  }
}

const mergeWallpaperData = (
  current: DesktopProfile,
  data: WallpaperBackupData,
  assetIdMap: Map<string, string>,
  importedAssetHashes: Map<string, string>,
  currentAssetHashes: Map<string, string>,
) => {
  const existingKeys = new Set(
    Object.values(current.wallpaper.items)
      .map((item) => getWallpaperDedupeKey(item, currentAssetHashes))
      .filter(Boolean),
  )
  const usedIds = new Set(Object.keys(current.wallpaper.items))
  const addedItems: DesktopWallpaperItem[] = []
  let skippedCount = 0
  data.customItems.forEach((item) => {
    const key = getWallpaperDedupeKey(item, importedAssetHashes)
    if (key && existingKeys.has(key)) {
      skippedCount += 1
      return
    }
    const id = usedIds.has(item.id) ? createId('wallpaper') : item.id
    usedIds.add(id)
    if (key) existingKeys.add(key)
    addedItems.push({ ...rewriteWallpaperAssets(item, assetIdMap), id, readonly: false })
  })
  return {
    profile: {
      ...current,
      wallpaper: {
        ...current.wallpaper,
        items: {
          ...current.wallpaper.items,
          ...Object.fromEntries(addedItems.map((item) => [item.id, item])),
        },
      },
      updatedAt: Date.now(),
    },
    addedWallpaperCount: addedItems.length,
    skippedCount,
  }
}

/** 根据覆盖或追加规则构建最终 Profile，不执行 IO。 */
export const buildImportedProfile = ({
  currentProfile,
  mode,
  desktopData,
  wallpaperData,
  assetIdMap,
  importedAssetHashes,
  currentAssetHashes,
}: BuildImportedProfileParams): ImportSummary => {
  let profile = currentProfile
  let addedPanelCount = 0
  let addedWallpaperCount = 0
  let addedSearchEngineCount = 0
  let hiddenItemCount = 0
  let skippedCount = 0

  if (desktopData) {
    if (mode === 'replace') {
      profile = replaceDesktopData(profile, desktopData, assetIdMap)
      addedPanelCount = desktopData.panels.length
      addedSearchEngineCount = desktopData.customSearchEngines.length
      hiddenItemCount = desktopData.panels.reduce(
        (count, panel) => count + getHiddenPositionIds(panel.positions, desktopData.grid).length,
        0,
      )
    } else {
      const result = mergeDesktopData(profile, desktopData, assetIdMap)
      profile = result.profile
      addedPanelCount = result.addedPanelCount
      addedSearchEngineCount = result.addedSearchEngineCount
      hiddenItemCount = result.hiddenItemCount
      skippedCount += result.skippedCount
    }
  }

  if (wallpaperData) {
    const result = mode === 'replace'
      ? replaceWallpaperData(profile, wallpaperData, assetIdMap)
      : mergeWallpaperData(
          profile,
          wallpaperData,
          assetIdMap,
          importedAssetHashes,
          currentAssetHashes,
        )
    profile = result.profile
    addedWallpaperCount = result.addedWallpaperCount
    skippedCount += result.skippedCount
  }

  return {
    mode,
    scope: desktopData && wallpaperData ? 'full' : desktopData ? 'desktop' : 'wallpaper',
    profile,
    addedPanelCount,
    addedWallpaperCount,
    addedSearchEngineCount,
    skippedCount,
    hiddenItemCount,
  }
}
