import { memo, useEffect, useRef } from 'react'

import { getActiveWallpaperItem, resolveWallpaperTuning } from '@/lib/desktop-core'
import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl'
import type { DesktopWallpaperConfig } from '@/types/desktop'

type DesktopWallpaperLayerProps = {
  /** 桌面壁纸配置。 */
  wallpaper: DesktopWallpaperConfig
}

const getImageSize = (fit: string) => (fit === 'fill' ? '100% 100%' : fit)

/** 桌面壁纸渲染层，只加载当前 active 壁纸。 */
const DesktopWallpaperLayerView = ({ wallpaper }: DesktopWallpaperLayerProps) => {
  const activeItem = getActiveWallpaperItem(wallpaper)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const localUrl = useAssetObjectUrl(
    activeItem?.source === 'upload'
      ? activeItem.localKey
      : undefined,
  )

  useEffect(() => {
    if (!activeItem || activeItem.kind !== 'video') return
    const video = videoRef.current
    if (!video) return

    const tuning = resolveWallpaperTuning(wallpaper.defaults, activeItem)
    video.volume = Math.max(0, Math.min(1, tuning.volume))
    video.playbackRate = Math.max(0.25, tuning.playbackRate)
  }, [activeItem, wallpaper.defaults])

  if (!activeItem) {
    return <div aria-hidden="true" className="absolute inset-0 bg-black" />
  }

  if (activeItem.kind === 'image') {
    const tuning = resolveWallpaperTuning(wallpaper.defaults, activeItem)
    const mediaUrl = activeItem.source === 'upload' ? localUrl : activeItem.url
    const blur = Math.max(0, tuning.blur)
    const bleed = blur * 2

    return (
      <div
        aria-hidden="true"
        className="absolute bg-center"
        style={{
          backgroundColor: tuning.background,
          backgroundImage: mediaUrl ? `url(${mediaUrl})` : undefined,
          backgroundPosition: tuning.position,
          backgroundRepeat: tuning.repeat,
          backgroundSize: getImageSize(tuning.fit),
          filter: `blur(${blur}px)`,
          bottom: -bleed,
          left: -bleed,
          right: -bleed,
          top: -bleed,
          transition:
            'background-color 260ms ease, background-position 260ms ease, filter 260ms ease, top 260ms ease, right 260ms ease, bottom 260ms ease, left 260ms ease',
          willChange: 'background-color, background-position, filter',
        }}
      />
    )
  }

  if (activeItem.kind === 'video') {
    const tuning = resolveWallpaperTuning(wallpaper.defaults, activeItem)
    const mediaUrl = activeItem.source === 'upload' ? localUrl : activeItem.url
    const blur = Math.max(0, tuning.blur)
    const bleed = blur * 2

    if (!mediaUrl) {
      if (activeItem.source === 'upload' && activeItem.localKey) {
        return <div aria-hidden="true" className="absolute inset-0 bg-black" />
      }

      console.error('视频壁纸缺少可播放地址', activeItem)
      return <div aria-hidden="true" className="absolute inset-0 bg-black" />
    }

    return (
      <video
        aria-hidden="true"
        autoPlay
        className="absolute size-auto"
        loop={tuning.loop}
        muted={tuning.muted}
        playsInline
        preload="auto"
        ref={videoRef}
        src={mediaUrl}
        style={{
          backgroundColor: '#000000',
          bottom: -bleed,
          filter: `blur(${blur}px)`,
          left: -bleed,
          objectFit: tuning.fit === 'fill' ? 'fill' : tuning.fit,
          right: -bleed,
          top: -bleed,
          transform: `scale(${Math.max(0.5, tuning.zoom)})`,
          transformOrigin: 'center',
          width: `calc(100% + ${bleed * 2}px)`,
          height: `calc(100% + ${bleed * 2}px)`,
        }}
      />
    )
  }

  const tuning = resolveWallpaperTuning(wallpaper.defaults, activeItem)
  const mediaUrl = activeItem.url

  return (
    mediaUrl
      ? (
        <iframe
          allow={tuning.allowAudio ? 'autoplay' : undefined}
          className="absolute inset-0 size-full bg-black"
          sandbox={tuning.sandbox === 'relaxed' ? undefined : 'allow-scripts allow-same-origin'}
          src={mediaUrl}
          style={{
            pointerEvents: tuning.allowInteraction ? 'auto' : 'none',
            transform: `scale(${Math.max(0.5, tuning.zoom)})`,
            transformOrigin: 'center',
          }}
          title="网页壁纸"
        />
      )
      : <div aria-hidden="true" className="absolute inset-0 bg-black" />
  )
}

export const DesktopWallpaperLayer = memo(DesktopWallpaperLayerView)

DesktopWallpaperLayer.displayName = 'DesktopWallpaperLayer'
