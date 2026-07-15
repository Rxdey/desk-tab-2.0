import { createDefaultProfile, DEFAULT_PROFILE_ID } from '@/constants/desktop'
import { assetsRepository } from '@/data/repositories/assets.repository'
import { desktopRepository } from '@/data/repositories/desktop.repository'
import {
  QUICK_ADD_PROFILE_CONFLICT,
  quickAddRepository,
} from '@/data/repositories/quick-add.repository'
import {
  createShortcutAppearance,
  createShortcutIconConfig,
  createShortcutId,
  inferShortcutNameFromUrl,
  normalizeShortcutUrl,
  placeShortcutInFirstAvailablePanel,
  type ShortcutIconDraftInput,
} from '@/lib/shortcut-core'
import { normalizePersistedProfile } from '@/store/modules/desktop-profile-normalization'
import type { ShortcutItem } from '@/types/desktop'

const MAX_PROFILE_COMMIT_ATTEMPTS = 3

export type QuickAddShortcutInput = {
  /** 导航标题。 */
  title: string
  /** 导航地址。 */
  href: string
  /** Popup 图标与外观草稿。 */
  iconDraft: ShortcutIconDraftInput
  /** 是否跟随全局外圆角。 */
  followGlobalRadius: boolean
  /** 独立外圆角比例。 */
  radiusRatio: number
  /** 网站图标 Blob；文字图标不传。 */
  faviconBlob?: Blob
  /** 网站图标资源名称。 */
  faviconName?: string
}

export type QuickAddShortcutResult =
  | {
      success: true
      panelId: string
      panelName: string
      createdPanel: boolean
    }
  | { success: false; error: string }

const createPanelId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? `panel-${crypto.randomUUID()}`
    : `panel-${Date.now()}-${Math.random().toString(16).slice(2)}`

/** 从 IndexedDB 读取当前最新档案，没有持久化数据时使用默认档案。 */
const readCurrentProfile = async () => {
  const result = await desktopRepository.getProfile(DEFAULT_PROFILE_ID)
  if (!result.success) return result
  return {
    success: true as const,
    data: result.data ? normalizePersistedProfile(result.data) : createDefaultProfile(),
    expectedUpdatedAt: result.data?.updatedAt ?? null,
  }
}

/** 读取 Popup 预览需要的少量桌面外观配置。 */
export const loadQuickAddDefaults = async () => {
  const result = await readCurrentProfile()
  if (!result.success) return result
  return {
    success: true as const,
    data: {
      globalRadiusRatio: result.data.iconStyle.radiusRatio,
    },
  }
}

/** Popup 专用保存流程：资源、档案与同步脏标记可靠提交。 */
export const quickAddShortcut = async (
  input: QuickAddShortcutInput,
): Promise<QuickAddShortcutResult> => {
  const href = normalizeShortcutUrl(input.href)
  if (!href) return { success: false, error: '请输入有效网址' }

  const title = input.title.trim() || inferShortcutNameFromUrl(href)
  if (!title) return { success: false, error: '请输入导航名称' }

  let localKey: string | undefined
  if (input.iconDraft.iconSource === 'upload') {
    if (!input.faviconBlob) {
      return { success: false, error: '当前网站没有可用图标，请改用文字图标' }
    }
    const assetResult = await assetsRepository.saveAsset({
      type: 'icon',
      name: input.faviconName || `${title}-favicon.png`,
      blob: input.faviconBlob,
    })
    if (!assetResult.success) return assetResult
    localKey = assetResult.data
  }

  const now = Date.now()
  const shortcut: ShortcutItem = {
    id: createShortcutId(),
    type: 'shortcut',
    title,
    href,
    icon: createShortcutIconConfig({
      draft: { ...input.iconDraft, title },
      localKey,
    }),
    appearance: createShortcutAppearance(
      undefined,
      input.followGlobalRadius,
      input.radiusRatio,
    ),
    createdAt: now,
    updatedAt: now,
  }

  let committed = false
  try {
    for (let attempt = 0; attempt < MAX_PROFILE_COMMIT_ATTEMPTS; attempt += 1) {
      const profileResult = await readCurrentProfile()
      if (!profileResult.success) return profileResult
      const placement = placeShortcutInFirstAvailablePanel(
        profileResult.data,
        shortcut,
        createPanelId(),
      )
      if (!placement) {
        return { success: false, error: '当前网格无法放置导航图标' }
      }

      const commitResult = await quickAddRepository.commit({
        expectedUpdatedAt: profileResult.expectedUpdatedAt,
        profile: placement.profile,
      })
      if (!commitResult.success) {
        if (commitResult.error === QUICK_ADD_PROFILE_CONFLICT) continue
        return commitResult
      }

      committed = true
      return {
        success: true,
        panelId: placement.panelId,
        panelName:
          commitResult.data.panels.find((panel) => panel.id === placement.panelId)
            ?.name || '桌面',
        createdPanel: placement.createdPanel,
      }
    }
    return { success: false, error: '桌面正在更新，请稍后重试' }
  } catch (error) {
    console.error('Popup 添加导航失败', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : '添加导航失败',
    }
  } finally {
    if (localKey && !committed) {
      const cleanupResult = await assetsRepository.removeAsset(localKey)
      if (!cleanupResult.success) {
        console.error('清理 Popup 临时图标失败', cleanupResult.error)
      }
    }
  }
}
