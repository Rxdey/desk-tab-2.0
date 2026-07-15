import { DEFAULT_ICON_INNER_RADIUS } from '@/constants/desktop'
import {
  findFirstAvailableShortcutPosition,
  getVisiblePositionMap,
} from '@/lib/desktop-core'
import type {
  DesktopIconConfig,
  DesktopItemAppearance,
  DesktopProfile,
  DesktopPanel,
  ShortcutItem,
} from '@/types/desktop'

export const DEFAULT_SHORTCUT_ICON_BACKGROUND = 'transparent'
export const DEFAULT_SHORTCUT_ICON_COLOR = '#ffffff'
export const DEFAULT_SHORTCUT_ICON_RADIUS = 22
export const DEFAULT_SHORTCUT_ICON_PADDING = 0

export type ShortcutIconDraftInput = {
  /** 导航标题，用于生成文字图标。 */
  title: string
  /** 图标来源。 */
  iconSource: 'text' | 'upload' | 'url'
  /** 自定义文字内容。 */
  textValue: string
  /** 远程图标地址。 */
  onlineIconUrl: string
  /** 图标背景。 */
  background: string
  /** 图标内容内边距。 */
  padding: number
  /** 图标内容内圆角。 */
  innerRadius: number
  /** 是否显示阴影。 */
  shadow: boolean
}

/** 生成桌面快捷方式稳定 ID。 */
export const createShortcutId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `shortcut-${crypto.randomUUID()}`
  }
  return `shortcut-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/** 规范化用户输入的网址，缺少协议时默认补充 HTTPS。 */
export const normalizeShortcutUrl = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return ''

  try {
    return new URL(trimmed).toString()
  } catch {
    try {
      return new URL(`https://${trimmed}`).toString()
    } catch {
      return ''
    }
  }
}

/** 标题为空时从网址主机名生成导航名称。 */
export const inferShortcutNameFromUrl = (url: string) => {
  try {
    const parsedUrl = new URL(url)
    return decodeURIComponent(parsedUrl.hostname).slice(0, 32)
  } catch {
    return url.slice(0, 32)
  }
}

/** 生成最多三个字符的文字图标内容。 */
export const getShortcutTextValue = (title: string, fallback?: string) => {
  const text = fallback?.trim() || title.trim()
  return text.slice(0, 3) || '?'
}

/** 保存单项圆角覆盖，同时保留其它外观字段。 */
export const createShortcutAppearance = (
  appearance: DesktopItemAppearance | undefined,
  followGlobalRadius: boolean,
  radiusRatio: number,
): DesktopItemAppearance | undefined => {
  const nextAppearance = { ...appearance }
  delete nextAppearance.radiusRatio
  if (!followGlobalRadius) {
    nextAppearance.radiusRatio = Math.min(0.5, Math.max(0, radiusRatio))
  }
  return Object.keys(nextAppearance).length > 0 ? nextAppearance : undefined
}

/** 由通用草稿创建导航图标配置。 */
export const createShortcutIconConfig = ({
  draft,
  localKey,
  baseIcon,
}: {
  draft: ShortcutIconDraftInput
  localKey?: string
  baseIcon?: DesktopIconConfig
}): DesktopIconConfig => {
  const commonIcon = {
    color: baseIcon?.color || DEFAULT_SHORTCUT_ICON_COLOR,
    background: draft.background,
    radius: baseIcon?.radius ?? DEFAULT_SHORTCUT_ICON_RADIUS,
    padding: draft.padding,
    innerRadius: draft.innerRadius ?? DEFAULT_ICON_INNER_RADIUS,
    shadow: draft.shadow,
  }

  if (draft.iconSource === 'upload') {
    return { ...commonIcon, source: 'upload', value: '', localKey }
  }
  if (draft.iconSource === 'url') {
    return {
      ...commonIcon,
      source: 'url',
      value: normalizeShortcutUrl(draft.onlineIconUrl),
    }
  }
  return {
    ...commonIcon,
    source: 'text',
    value: getShortcutTextValue(draft.title, draft.textValue),
  }
}

export type PlaceShortcutResult = {
  /** 已加入快捷方式的新档案。 */
  profile: DesktopProfile
  /** 实际落位的桌面 ID。 */
  panelId: string
  /** 是否因所有现有桌面已满而创建了新桌面。 */
  createdPanel: boolean
}

/**
 * 从第一个桌面开始顺序寻找 1×1 空位；全部已满时追加一个桌面。
 * 隐藏项目沿用现有规则，不参与当前可见网格的占位计算。
 */
export const placeShortcutInFirstAvailablePanel = (
  profile: DesktopProfile,
  shortcut: ShortcutItem,
  newPanelId: string,
): PlaceShortcutResult | null => {
  if (
    profile.panels.some((panel) =>
      panel.items.some((item) => item.id === shortcut.id),
    )
  ) {
    console.error('快捷方式落位失败，桌面已存在同 ID 项目', shortcut.id)
    return null
  }

  const now = Date.now()
  const nextShortcut: ShortcutItem = {
    ...shortcut,
    createdAt: shortcut.createdAt || now,
    updatedAt: now,
  }

  for (const panel of profile.panels) {
    const position = findFirstAvailableShortcutPosition(
      shortcut.id,
      getVisiblePositionMap(panel.positions, profile.grid),
      profile.grid,
    )
    if (!position) continue

    const nextPanel: DesktopPanel = {
      ...panel,
      items: [...panel.items, nextShortcut],
      positions: { ...panel.positions, [shortcut.id]: position },
    }
    return {
      profile: {
        ...profile,
        panels: profile.panels.map((currentPanel) =>
          currentPanel.id === panel.id ? nextPanel : currentPanel,
        ),
        updatedAt: now,
      },
      panelId: panel.id,
      createdPanel: false,
    }
  }

  const position = findFirstAvailableShortcutPosition(
    shortcut.id,
    {},
    profile.grid,
  )
  if (!position) {
    console.error('快捷方式落位失败，当前网格无法放置 1×1 项目')
    return null
  }

  return {
    profile: {
      ...profile,
      panels: [
        ...profile.panels,
        {
          id: newPanelId,
          name: `桌面 ${profile.panels.length + 1}`,
          items: [nextShortcut],
          positions: { [shortcut.id]: position },
        },
      ],
      updatedAt: now,
    },
    panelId: newPanelId,
    createdPanel: true,
  }
}
