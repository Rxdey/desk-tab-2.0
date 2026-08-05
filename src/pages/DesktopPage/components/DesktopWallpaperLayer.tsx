import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type SyntheticEvent,
} from 'react'

import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl'
import { getActiveWallpaperItem, resolveWallpaperTuning } from '@/lib/desktop-core'
import type {
  DesktopWallpaperConfig,
  DesktopWallpaperItem,
} from '@/types/desktop'

type DesktopWallpaperLayerProps = {
  /** 桌面壁纸配置。 */
  wallpaper: DesktopWallpaperConfig
}

const WALLPAPER_FADE_DURATION_MS = 180

const getImageSize = (fit: string) => (fit === 'fill' ? '100% 100%' : fit)

/** 生成只与媒体资源本身相关的标识，调节模糊和位置时不重新等待。 */
const getWallpaperMediaKey = (item: DesktopWallpaperItem | null) =>
  item
    ? JSON.stringify([
        item.id,
        item.kind,
        item.source,
        item.localKey ?? '',
        item.url ?? '',
      ])
    : 'wallpaper:none'

/** 桌面壁纸渲染层，只加载当前 active 壁纸并在媒体就绪后淡入。 */
const DesktopWallpaperLayerView = ({ wallpaper }: DesktopWallpaperLayerProps) => {
  const activeItem = getActiveWallpaperItem(wallpaper)
  const mediaKey = getWallpaperMediaKey(activeItem)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const initialMediaKeyRef = useRef(mediaKey)
  const currentMediaKeyRef = useRef(mediaKey)
  const [loadedMediaKey, setLoadedMediaKey] = useState<string | null>(null)
  currentMediaKeyRef.current = mediaKey
  const localUrl = useAssetObjectUrl(
    activeItem?.source === 'upload'
      ? activeItem.localKey
      : undefined,
  )
  const mediaUrl = activeItem?.source === 'upload'
    ? localUrl
    : activeItem?.url
  const mediaLoaded = loadedMediaKey === mediaKey
  const mediaVisible = initialMediaKeyRef.current === mediaKey || mediaLoaded

  /** 标记当前媒体真实可见，忽略已经切换掉的资源回调。 */
  const markMediaLoaded = useCallback(() => {
    if (currentMediaKeyRef.current !== mediaKey) return
    setLoadedMediaKey(mediaKey)
  }, [mediaKey])

  useEffect(() => {
    if (!activeItem || activeItem.kind !== 'video') return
    const video = videoRef.current
    if (!video) return

    const tuning = resolveWallpaperTuning(wallpaper.defaults, activeItem)
    video.volume = Math.max(0, Math.min(1, tuning.volume))
    video.playbackRate = Math.max(0.25, tuning.playbackRate)
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      markMediaLoaded()
    }
  }, [activeItem, markMediaLoaded, mediaUrl, wallpaper.defaults])

  /** 图片 load 后继续等待解码，避免背景层首次绘制仍为空白。 */
  const handleImageLoad = useCallback(
    (event: SyntheticEvent<HTMLImageElement>) => {
      const image = event.currentTarget
      void image
        .decode()
        .catch((error: unknown) => {
          console.error('壁纸图片解码失败，使用已加载图片继续渲染', error)
        })
        .finally(markMediaLoaded)
    },
    [markMediaLoaded],
  )

  const handleImageError = useCallback(() => {
    console.error('壁纸图片加载失败', mediaUrl)
  }, [mediaUrl])

  const handleVideoError = useCallback(() => {
    console.error('视频壁纸加载失败', mediaUrl)
  }, [mediaUrl])

  if (!activeItem) {
    return <div aria-hidden="true" className="absolute inset-0 bg-black" />
  }

  if (activeItem.kind === 'image') {
    const tuning = resolveWallpaperTuning(wallpaper.defaults, activeItem)
    const blur = Math.max(0, tuning.blur)
    const bleed = blur * 2

    return (
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden"
        style={{ backgroundColor: tuning.background }}
      >
        <div
          className="absolute bg-center"
          style={{
            backgroundImage: mediaUrl ? `url(${mediaUrl})` : undefined,
            backgroundPosition: tuning.position,
            backgroundRepeat: tuning.repeat,
            backgroundSize: getImageSize(tuning.fit),
            filter: `blur(${blur}px)`,
            bottom: -bleed,
            left: -bleed,
            opacity: mediaVisible ? 1 : 0,
            right: -bleed,
            top: -bleed,
            transition: [
              `opacity ${WALLPAPER_FADE_DURATION_MS}ms ease-out`,
              'background-position 260ms ease',
              'filter 260ms ease',
              'top 260ms ease',
              'right 260ms ease',
              'bottom 260ms ease',
              'left 260ms ease',
            ].join(', '),
            willChange: 'opacity, background-position, filter',
          }}
        />
        {mediaUrl ? (
          <img
            alt=""
            className="pointer-events-none absolute size-px opacity-0"
            onError={handleImageError}
            onLoad={handleImageLoad}
            src={mediaUrl}
          />
        ) : null}
      </div>
    )
  }

  if (activeItem.kind === 'video') {
    const tuning = resolveWallpaperTuning(wallpaper.defaults, activeItem)
    const blur = Math.max(0, tuning.blur)
    const bleed = blur * 2

    return (
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden"
        style={{ backgroundColor: '#000000' }}
      >
        {mediaUrl ? (
          <video
            autoPlay
            className="absolute size-auto"
            loop={tuning.loop}
            muted={tuning.muted}
            onError={handleVideoError}
            onLoadedData={markMediaLoaded}
            playsInline
            preload="auto"
            ref={videoRef}
            src={mediaUrl}
            style={{
              bottom: -bleed,
              filter: `blur(${blur}px)`,
              left: -bleed,
              objectFit: tuning.fit === 'fill' ? 'fill' : tuning.fit,
              opacity: mediaVisible ? 1 : 0,
              right: -bleed,
              top: -bleed,
              transform: `scale(${Math.max(0.5, tuning.zoom)})`,
              transformOrigin: 'center',
              transition: `opacity ${WALLPAPER_FADE_DURATION_MS}ms ease-out`,
              width: `calc(100% + ${bleed * 2}px)`,
              height: `calc(100% + ${bleed * 2}px)`,
              willChange: 'opacity, filter, transform',
            }}
          />
        ) : null}
      </div>
    )
  }

  const tuning = resolveWallpaperTuning(wallpaper.defaults, activeItem)

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-black">
      {mediaUrl ? (
        <iframe
          allow={tuning.allowAudio ? 'autoplay' : undefined}
          className="absolute inset-0 size-full bg-black"
          onLoad={markMediaLoaded}
          sandbox={
            tuning.sandbox === 'relaxed'
              ? undefined
              : 'allow-scripts allow-same-origin'
          }
          src={mediaUrl}
          style={{
            opacity: mediaVisible ? 1 : 0,
            pointerEvents: tuning.allowInteraction ? 'auto' : 'none',
            transform: `scale(${Math.max(0.5, tuning.zoom)})`,
            transformOrigin: 'center',
            transition: `opacity ${WALLPAPER_FADE_DURATION_MS}ms ease-out`,
          }}
          title="网页壁纸"
        />
      ) : null}
    </div>
  )
}

export const DesktopWallpaperLayer = memo(DesktopWallpaperLayerView)

DesktopWallpaperLayer.displayName = 'DesktopWallpaperLayer'
