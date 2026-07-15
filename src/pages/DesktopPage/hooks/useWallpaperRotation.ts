import { useEffect, useRef } from 'react'

import type { DesktopWallpaperConfig } from '@/types/desktop'

const MIN_WALLPAPER_INTERVAL_MS = 5_000

const getPlayableIds = (wallpaper: DesktopWallpaperConfig) =>
  (wallpaper.strategy.playlist?.ids ?? []).filter((id) => !!wallpaper.items[id])

/** 运行桌面壁纸播放策略；旧的 manual 值按当前界面语义视为定时轮播。 */
export const useWallpaperRotation = (
  wallpaper: DesktopWallpaperConfig,
  setActiveWallpaper: (wallpaperId: string) => boolean,
) => {
  const randomInitializedRef = useRef(false)
  const activeId = wallpaper.strategy.activeId
  const mode = wallpaper.strategy.mode
  const playlist = wallpaper.strategy.playlist
  const switchMode =
    !playlist || playlist.switchMode === 'manual'
      ? 'interval'
      : playlist.switchMode
  const playableIds = getPlayableIds(wallpaper)
  const playableKey = playableIds.join('\u0000')

  useEffect(() => {
    if (mode !== 'playlist' || switchMode !== 'randomOnOpen') {
      randomInitializedRef.current = false
      return
    }
    if (randomInitializedRef.current || playableIds.length === 0) return
    randomInitializedRef.current = true

    const candidates =
      playableIds.length > 1
        ? playableIds.filter((id) => id !== activeId)
        : playableIds
    const nextId = candidates[Math.floor(Math.random() * candidates.length)]
    if (nextId && nextId !== activeId) setActiveWallpaper(nextId)
  }, [activeId, mode, playableKey, setActiveWallpaper, switchMode])

  useEffect(() => {
    if (
      mode !== 'playlist' ||
      switchMode !== 'interval' ||
      playableIds.length < 2
    ) {
      return
    }

    const intervalMs = Math.max(
      MIN_WALLPAPER_INTERVAL_MS,
      playlist?.intervalMs ?? 300_000,
    )
    const timer = window.setTimeout(() => {
      const currentIndex = playableIds.indexOf(activeId ?? '')
      const nextId = playableIds[(currentIndex + 1 + playableIds.length) % playableIds.length]
      if (nextId) setActiveWallpaper(nextId)
    }, intervalMs)

    return () => window.clearTimeout(timer)
  }, [activeId, mode, playableKey, playlist?.intervalMs, setActiveWallpaper, switchMode])
}
