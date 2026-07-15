import {
  DESKTOP_FOLDER_SIZE_PRESETS,
  DESKTOP_SHORTCUT_SIZE_PRESETS,
  DRAG_SCRATCH_PANEL_PREFIX,
} from '@/constants/desktop'
import {
  findFirstAvailablePosition,
  validatePositionMap as validateCorePositionMap,
} from '@/lib/desktop-core'
import type {
  DesktopGridConfig,
  DesktopItem,
  DesktopPanel,
  DesktopPosition,
  DesktopShortcutSizePreset,
  FolderItem,
  ShortcutItem,
} from '@/types/desktop'

export const isSingleCellPosition = (position: DesktopPosition | undefined) =>
  !!position && position.spanX === 1 && position.spanY === 1

export const isShortcutItem = (
  item: DesktopItem | undefined,
): item is ShortcutItem => item?.type === 'shortcut'

export const isFolderItem = (
  item: DesktopItem | undefined,
): item is FolderItem => item?.type === 'folder'

export const isPushMovableItem = (item: DesktopItem | undefined) =>
  item?.type === 'shortcut' || item?.type === 'folder'

/** 桌面顶层三类项目均可作为布局移动来源；Widget 仍不能作为被排挤目标。 */
export const isDesktopLayoutSourceItem = (item: DesktopItem | undefined) =>
  item?.type === 'shortcut' || item?.type === 'folder' || item?.type === 'widget'

export const validatePositionMap = (
  positions: Record<string, DesktopPosition>,
  grid: DesktopGridConfig,
) => {
  const result = validateCorePositionMap(positions, grid)
  return result.success ? null : result.error
}

export const normalizeSingleCellPosition = (
  itemId: string,
  position: DesktopPosition,
): DesktopPosition => ({ ...position, id: itemId, spanX: 1, spanY: 1 })

export const normalizeDesktopPosition = (
  itemId: string,
  position: DesktopPosition,
): DesktopPosition => ({ ...position, id: itemId })

export const getShortcutSizePreset = (
  sizePreset: DesktopShortcutSizePreset,
) => DESKTOP_SHORTCUT_SIZE_PRESETS.find((item) => item.id === sizePreset) ?? null

export const getFolderSizePreset = (
  sizePreset: DesktopShortcutSizePreset,
) => DESKTOP_FOLDER_SIZE_PRESETS.find((item) => item.id === sizePreset) ?? null

const normalizeMoves = (
  panel: DesktopPanel,
  sourceItemId: string,
  moves: Record<string, DesktopPosition>,
  requireMoves: boolean,
  errorPrefix: string,
) => {
  const nextMoves: Record<string, DesktopPosition> = {}
  const entries = Object.entries(moves)
  const itemById = new Map(panel.items.map((item) => [item.id, item]))
  if (requireMoves && entries.length === 0) {
    return { success: false as const, error: '缺少被排挤项目' }
  }
  for (const [itemId, nextPosition] of entries) {
    const item = itemById.get(itemId)
    if (
      itemId === sourceItemId ||
      !isPushMovableItem(item) ||
      !panel.positions[itemId]
    ) {
      return { success: false as const, error: `${errorPrefix}：${itemId}` }
    }
    nextMoves[itemId] = normalizeDesktopPosition(itemId, nextPosition)
  }
  return { success: true as const, data: nextMoves }
}

export const normalizePushMoves = (
  panel: DesktopPanel,
  sourceItemId: string,
  moves: Record<string, DesktopPosition>,
) => normalizeMoves(panel, sourceItemId, moves, true, '被排挤项目不可移动')

export const normalizeLayoutPlanMoves = (
  panel: DesktopPanel,
  sourceItemId: string,
  moves: Record<string, DesktopPosition>,
) => normalizeMoves(panel, sourceItemId, moves, false, '布局计划包含不可移动项目')

export const createFolderId = (panel: DesktopPanel) => {
  let id = `folder-${Date.now()}`
  let seed = 1
  while (panel.items.some((item) => item.id === id)) {
    id = `folder-${Date.now()}-${seed}`
    seed += 1
  }
  return id
}

export const createDragScratchPanelId = () =>
  `${DRAG_SCRATCH_PANEL_PREFIX}-${Date.now()}`

export const createDesktopPanelId = (panels: DesktopPanel[]) => {
  let id = `panel-${crypto.randomUUID()}`
  while (panels.some((panel) => panel.id === id)) {
    id = `panel-${crypto.randomUUID()}`
  }
  return id
}

export const isEmptyPanel = (panel: DesktopPanel) =>
  panel.items.length === 0 && Object.keys(panel.positions).length === 0

export const hasPanel = (panels: DesktopPanel[], panelId: string) =>
  panels.some((panel) => panel.id === panelId)

export const omitPositionIds = (
  positions: Record<string, DesktopPosition>,
  ids: string[],
) => {
  const omittedIds = new Set(ids)
  return Object.fromEntries(
    Object.entries(positions).filter(([id]) => !omittedIds.has(id)),
  )
}

export const findFirstAvailableShortcutPosition = (
  shortcutId: string,
  positions: Record<string, DesktopPosition>,
  grid: DesktopGridConfig,
) => findFirstAvailablePosition(shortcutId, 1, 1, positions, grid)

export { findFirstAvailablePosition }

export const normalizePanelFolders = (panel: DesktopPanel): DesktopPanel => {
  let items = [...panel.items]
  let positions = { ...panel.positions }
  let changed = false
  panel.items.forEach((item) => {
    if (item.type !== 'folder') return
    const position = positions[item.id]
    if (item.children.length === 0) {
      items = items.filter((currentItem) => currentItem.id !== item.id)
      delete positions[item.id]
      changed = true
      return
    }
    if (item.children.length !== 1 || !position) return
    const shortcut = item.children[0]
    if (!shortcut) return
    items = items.map((currentItem) =>
      currentItem.id === item.id
        ? { ...shortcut, updatedAt: Date.now() }
        : currentItem,
    )
    delete positions[item.id]
    positions = {
      ...positions,
      [shortcut.id]: {
        ...position,
        id: shortcut.id,
        spanX: 1,
        spanY: 1,
      },
    }
    changed = true
  })
  return changed ? { ...panel, items, positions } : panel
}
