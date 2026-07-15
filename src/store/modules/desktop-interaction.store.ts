import { create } from 'zustand'

import { DEFAULT_PANEL_ID } from '@/constants/desktop'

export type DesktopSettingsTab =
  'wallpaper' | 'mask' | 'search' | 'shortcut' | 'layout'

type DesktopInteractionStore = {
  /** 当前正在查看的桌面面板 ID，不属于可持久化桌面数据。 */
  activePanelId: string
  /** 当前打开的文件夹 ID。 */
  activeFolderId: string | null
  /** 设置抽屉是否打开，仅属于运行时 UI 状态。 */
  isSettingsDrawerOpen: boolean
  /** 设置抽屉当前分区。 */
  settingsTab: DesktopSettingsTab
  /** 是否处于编辑主页模式，仅属于运行时 UI 状态。 */
  isHomeEditing: boolean
  /** 最近一次指针点击位置，用于弹窗开合动画起点。 */
  modalPointer: {
    x: number
    y: number
    at: number
  } | null
  /** 切换当前查看的桌面面板。 */
  setActivePanelId: (panelId: string) => void
  /** 设置抽屉开合。 */
  setSettingsDrawerOpen: (open: boolean) => void
  /** 切换设置抽屉分区。 */
  setSettingsTab: (tab: DesktopSettingsTab) => void
  /** 进入编辑主页模式。 */
  enterHomeEditMode: () => void
  /** 退出编辑主页模式。 */
  exitHomeEditMode: () => void
  /** 打开文件夹弹窗。 */
  openFolder: (folderId: string) => void
  /** 关闭文件夹弹窗。 */
  closeFolder: () => void
  /** 记录最近一次弹窗触发指针位置。 */
  setModalPointer: (pointer: DesktopInteractionStore['modalPointer']) => void
  /** 重置运行时交互状态。 */
  resetInteraction: () => void
}

export const useDesktopInteractionStore = create<DesktopInteractionStore>(
  (set) => ({
    activePanelId: DEFAULT_PANEL_ID,
    activeFolderId: null,
    isSettingsDrawerOpen: false,
    settingsTab: 'wallpaper',
    isHomeEditing: false,
    modalPointer: null,
    setActivePanelId: (panelId) => {
      if (!panelId) {
        console.error('切换桌面失败，面板 ID 为空')
        return
      }

      set({ activePanelId: panelId })
    },
    setSettingsDrawerOpen: (open) => set({ isSettingsDrawerOpen: open }),
    setSettingsTab: (tab) => set({ settingsTab: tab }),
    enterHomeEditMode: () => set({ isHomeEditing: true }),
    exitHomeEditMode: () => set({ isHomeEditing: false }),
    openFolder: (folderId) => {
      if (!folderId) {
        console.error('打开文件夹失败，文件夹 ID 为空')
        return
      }

      set({ activeFolderId: folderId })
    },
    closeFolder: () => set({ activeFolderId: null }),
    setModalPointer: (pointer) => set({ modalPointer: pointer }),
    resetInteraction: () =>
      set({
        activePanelId: DEFAULT_PANEL_ID,
        activeFolderId: null,
        isSettingsDrawerOpen: false,
        settingsTab: 'wallpaper',
        isHomeEditing: false,
        modalPointer: null,
      }),
  }),
)
