import { getActiveWallpaperItem } from '@/lib/desktop-core'
import {
  preloadAssetObjectUrls,
  type AssetObjectUrlPreload,
} from '@/services/assets/asset-object-url-cache'
import type { DesktopIconConfig, DesktopProfile } from '@/types/desktop'

type ProfileVisualSources = {
  /** 需要创建 Object URL 的图片资源。 */
  localImageKeys: string[]
  /** 需要创建 Object URL、但不按图片解码的媒体资源。 */
  localMediaKeys: string[]
  /** 可由浏览器直接加载的图片地址。 */
  imageUrls: string[]
}

export type ProfileVisualPreload = {
  /** 当前能够预热的资源均已准备完成。 */
  ready: Promise<void>
  /** 释放预热阶段持有的 Object URL 引用。 */
  release: () => void
}

const appendIconSource = (
  sources: ProfileVisualSources,
  icon: DesktopIconConfig,
) => {
  if (icon.source === 'upload' && icon.localKey) {
    sources.localImageKeys.push(icon.localKey)
    return
  }

  if ((icon.source === 'url' || icon.source === 'favicon') && icon.value) {
    sources.imageUrls.push(icon.value)
  }
}

/** 收集会参与桌面渲染的图片资源；壁纸库中未启用的大媒体不在首屏读取。 */
const collectProfileVisualSources = (
  profile: DesktopProfile,
): ProfileVisualSources => {
  const sources: ProfileVisualSources = {
    localImageKeys: [],
    localMediaKeys: [],
    imageUrls: [],
  }

  profile.searchEngines.forEach((engine) =>
    appendIconSource(sources, engine.icon),
  )
  profile.panels.forEach((panel) => {
    panel.items.forEach((item) => {
      if (item.type === 'widget') {
        sources.localImageKeys.push(...Object.values(item.assets))
        return
      }

      appendIconSource(sources, item.icon)
      if (item.type === 'folder') {
        item.children.forEach((child) =>
          appendIconSource(sources, child.icon),
        )
      }
    })
  })

  const wallpaper = getActiveWallpaperItem(profile.wallpaper)
  if (wallpaper?.source === 'upload' && wallpaper.localKey) {
    const target =
      wallpaper.kind === 'image'
        ? sources.localImageKeys
        : sources.localMediaKeys
    target.push(wallpaper.localKey)
  } else if (wallpaper?.kind === 'image' && wallpaper.url) {
    sources.imageUrls.push(wallpaper.url)
  }

  return {
    localImageKeys: Array.from(new Set(sources.localImageKeys.filter(Boolean))),
    localMediaKeys: Array.from(new Set(sources.localMediaKeys.filter(Boolean))),
    imageUrls: Array.from(new Set(sources.imageUrls.filter(Boolean))),
  }
}

/** 让浏览器尽早加载并解码图片，失败不阻断 Profile 水合。 */
const preloadImage = (url: string) =>
  new Promise<void>((resolve) => {
    const image = new Image()
    image.onload = () => {
      void image
        .decode()
        .catch((error: unknown) => {
          console.error('水合阶段图片解码失败', error)
        })
        .finally(resolve)
    }
    image.onerror = () => {
      console.error('水合阶段图片加载失败', url)
      resolve()
    }
    image.src = url
  })

const combinePreloads = (
  imageAssets: AssetObjectUrlPreload,
  mediaAssets: AssetObjectUrlPreload,
  imageUrls: string[],
): ProfileVisualPreload => ({
  ready: Promise.all([
    imageAssets.ready.then((urls) =>
      Promise.all([...urls, ...imageUrls].map(preloadImage)),
    ),
    mediaAssets.ready,
  ]).then(() => undefined),
  release: () => {
    imageAssets.release()
    mediaAssets.release()
  },
})

/** 在 Profile 可用、React 桌面尚未挂载时启动全部首屏视觉资源预热。 */
export const preloadProfileVisuals = (
  profile: DesktopProfile,
): ProfileVisualPreload => {
  const sources = collectProfileVisualSources(profile)
  return combinePreloads(
    preloadAssetObjectUrls(sources.localImageKeys),
    preloadAssetObjectUrls(sources.localMediaKeys),
    sources.imageUrls,
  )
}
