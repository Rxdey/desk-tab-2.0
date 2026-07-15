import { validatePositionMap } from '@/lib/desktop-core'

import type { DesktopBackupData, WallpaperBackupData } from './types'

/** 校验桌面负载中项目、位置映射与全局 ID 的一致性。 */
export const validateDesktopBackupStructure = (data: DesktopBackupData) => {
  const globalIds = new Set<string>()
  for (const panel of data.panels) {
    if (globalIds.has(panel.id)) return '备份中存在重复桌面 ID'
    globalIds.add(panel.id)
    const itemIds = new Set(panel.items.map((item) => item.id))
    if (itemIds.size !== panel.items.length) return '备份桌面中存在重复项目 ID'
    if (Object.keys(panel.positions).some((id) => !itemIds.has(id))) {
      return '备份中存在无法对应项目的位置记录'
    }
    if (Object.entries(panel.positions).some(([id, position]) => position.id !== id)) {
      return '备份中的位置 ID 与项目映射不一致'
    }
    if (panel.items.some((item) => !panel.positions[item.id])) {
      return '备份中存在缺少位置的桌面项目'
    }
    for (const item of panel.items) {
      if (globalIds.has(item.id)) return '备份中存在跨桌面重复项目 ID'
      globalIds.add(item.id)
      if (item.type === 'folder') {
        for (const child of item.children) {
          if (globalIds.has(child.id)) return '备份中存在重复文件夹子项 ID'
          globalIds.add(child.id)
        }
      }
    }
    const validation = validatePositionMap(panel.positions, data.grid)
    if (!validation.success) return validation.error
  }
  const builtinEngineIds = data.builtinSearchEngines.map((engine) => engine.id)
  if (new Set(builtinEngineIds).size !== builtinEngineIds.length) {
    return '备份中存在重复内置搜索引擎偏好'
  }
  const customEngineIds = data.customSearchEngines.map((engine) => engine.id)
  if (
    new Set(customEngineIds).size !== customEngineIds.length ||
    data.customSearchEngines.some((engine) => engine.readonly)
  ) {
    return '备份中存在无效自定义搜索引擎'
  }
  return null
}

/** 校验壁纸负载的唯一标识。 */
export const validateWallpaperBackupStructure = (data: WallpaperBackupData) => {
  const ids = data.customItems.map((item) => item.id)
  return new Set(ids).size === ids.length ? null : '备份中存在重复壁纸 ID'
}

