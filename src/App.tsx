import { ThemeProvider } from 'next-themes'
import { useEffect, useRef, useState } from 'react'

import { Toaster } from '@/components/ui/sonner'
import { DEFAULT_PANEL_ID } from '@/constants/desktop'
import { desktopRepository } from '@/data/repositories/desktop.repository'
import { subscribeToDesktopProfileUpdates } from '@/services/profile/profile-updates'
import { DesktopPage } from '@/pages/DesktopPage'
import { useModalPointerTracker } from '@/hooks/useModalPointerTracker'
import { useDesktopInteractionStore } from '@/store/modules/desktop-interaction.store'
import { normalizePersistedProfile } from '@/store/modules/desktop-profile-normalization'
import {
  flushDesktopProfilePersistence,
  useDesktopProfileStore,
} from '@/store/modules/desktop-profile.store'
import { useDesktopSyncStore } from '@/store/modules/desktop-sync.store'

const App = () => {
  const [desktopRevision, setDesktopRevision] = useState(0)
  const profileUpdateSequenceRef = useRef(0)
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
    return subscribeToDesktopProfileUpdates((message) => {
      if (message.reason === 'clear') {
        window.location.reload()
        return
      }
      const sequence = profileUpdateSequenceRef.current + 1
      profileUpdateSequenceRef.current = sequence
      void (async () => {
        let result: Awaited<ReturnType<typeof desktopRepository.getProfile>> | null = null
        for (let attempt = 0; attempt < 3; attempt += 1) {
          if (!await flushDesktopProfilePersistence()) return
          const profileBeforeRead = useDesktopProfileStore.getState().profile
          result = await desktopRepository.getProfile(profileBeforeRead.id)
          if (useDesktopProfileStore.getState().profile === profileBeforeRead) break
          result = null
        }
        if (!result || !result.success || !result.data) {
          console.error(
            '刷新其它页面提交的桌面数据失败',
            !result
              ? '桌面数据持续变化'
              : result.success
                ? '桌面档案不存在'
                : result.error,
          )
          return
        }
        if (profileUpdateSequenceRef.current !== sequence) return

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
    }, flushDesktopProfilePersistence)
  }, [isHydrated])

  useEffect(() => {
    const flushOnPageHide = () => {
      void flushDesktopProfilePersistence()
    }
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flushOnPageHide()
    }
    window.addEventListener('pagehide', flushOnPageHide)
    document.addEventListener('visibilitychange', flushWhenHidden)
    return () => {
      window.removeEventListener('pagehide', flushOnPageHide)
      document.removeEventListener('visibilitychange', flushWhenHidden)
    }
  }, [])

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
          className="h-full"
          role="status"
        />
      )}
      <Toaster position="top-center" />
    </ThemeProvider>
  )
}

export default App
