import { ThemeProvider } from 'next-themes'
import { useEffect, useState } from 'react'

import { DEFAULT_PANEL_ID } from '@/constants/desktop'
import { desktopRepository } from '@/data/repositories/desktop.repository'
import { subscribeToDesktopProfileUpdates } from '@/extension/profile-updates'
import { DesktopPage } from '@/pages/DesktopPage'
import { useModalPointerTracker } from '@/hooks/useModalPointerTracker'
import { useDesktopInteractionStore } from '@/store/modules/desktop-interaction.store'
import { normalizePersistedProfile } from '@/store/modules/desktop-profile-normalization'
import { useDesktopProfileStore } from '@/store/modules/desktop-profile.store'
import { useDesktopSyncStore } from '@/store/modules/desktop-sync.store'

const App = () => {
  const [desktopRevision, setDesktopRevision] = useState(0)
  const isHydrated = useDesktopProfileStore((state) => state.isHydrated)
  const hydrateProfile = useDesktopProfileStore((state) => state.hydrateProfile)
  const bootstrapSync = useDesktopSyncStore((state) => state.bootstrap)

  useModalPointerTracker()

  useEffect(() => {
    void hydrateProfile()
  }, [hydrateProfile])

  useEffect(() => {
    if (isHydrated) void bootstrapSync()
  }, [bootstrapSync, isHydrated])

  useEffect(() => {
    if (!isHydrated) return
    return subscribeToDesktopProfileUpdates(() => {
      void (async () => {
        const result = await desktopRepository.getProfile(
          useDesktopProfileStore.getState().profile.id,
        )
        if (!result.success || !result.data) {
          console.error(
            '刷新 Popup 新增的桌面数据失败',
            result.success ? '桌面档案不存在' : result.error,
          )
          return
        }

        const nextProfile = normalizePersistedProfile(result.data)
        const interactionStore = useDesktopInteractionStore.getState()
        const previousPanelId = interactionStore.activePanelId
        useDesktopProfileStore.getState().adoptImportedProfile(nextProfile)
        interactionStore.resetInteraction()
        interactionStore.setActivePanelId(
          nextProfile.panels.some((panel) => panel.id === previousPanelId)
            ? previousPanelId
            : nextProfile.panels[0]?.id ?? DEFAULT_PANEL_ID,
        )
        setDesktopRevision((revision) => revision + 1)
      })()
    })
  }, [isHydrated])

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      storageKey="desk-tab-theme"
    >
      {isHydrated ? (
        <DesktopPage key={desktopRevision} />
      ) : (
        <div
          aria-label="正在加载桌面"
          className="h-full bg-zinc-950"
          role="status"
        />
      )}
    </ThemeProvider>
  )
}

export default App
