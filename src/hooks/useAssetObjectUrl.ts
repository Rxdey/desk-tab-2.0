import { useEffect, useState } from 'react'

import { assetsRepository } from '@/data/repositories/assets.repository'

type CachedObjectUrl = {
  /** 已创建的 Object URL。 */
  url: string
  /** 同一资源共享的加载任务。 */
  loadPromise: Promise<string>
  /** 当前使用该地址的组件数量。 */
  referenceCount: number
  /** 延迟释放任务，允许拖拽浮层和真实节点无缝交接。 */
  releaseTimer: ReturnType<typeof setTimeout> | null
}

const OBJECT_URL_RELEASE_DELAY = 1000
const objectUrlCache = new Map<string, CachedObjectUrl>()

const createCacheEntry = (localKey: string) => {
  const entry: CachedObjectUrl = {
    url: '',
    loadPromise: Promise.resolve(''),
    referenceCount: 0,
    releaseTimer: null,
  }

  entry.loadPromise = assetsRepository.getAssetBlob(localKey).then((result) => {
    if (!result.success || !result.data) return ''
    entry.url = URL.createObjectURL(result.data)
    return entry.url
  })
  objectUrlCache.set(localKey, entry)
  return entry
}

const acquireObjectUrl = (localKey: string) => {
  const entry = objectUrlCache.get(localKey) ?? createCacheEntry(localKey)
  if (entry.releaseTimer) {
    clearTimeout(entry.releaseTimer)
    entry.releaseTimer = null
  }
  entry.referenceCount += 1
  return entry.loadPromise
}

const releaseObjectUrl = (localKey: string) => {
  const entry = objectUrlCache.get(localKey)
  if (!entry) return
  entry.referenceCount = Math.max(0, entry.referenceCount - 1)
  if (entry.referenceCount > 0 || entry.releaseTimer) return

  entry.releaseTimer = setTimeout(async () => {
    await entry.loadPromise
    if (entry.referenceCount > 0) return
    if (entry.url) URL.revokeObjectURL(entry.url)
    if (objectUrlCache.get(localKey) === entry) objectUrlCache.delete(localKey)
  }, OBJECT_URL_RELEASE_DELAY)
}

const getCachedObjectUrl = (localKey?: string) =>
  localKey ? (objectUrlCache.get(localKey)?.url ?? '') : ''

/** 将 IndexedDB 中的 Blob 资源转换为浏览器可渲染的 Object URL。 */
export const useAssetObjectUrl = (localKey?: string) => {
  const [loadedAsset, setLoadedAsset] = useState<{
    localKey?: string
    url: string
  }>(() => ({ localKey, url: getCachedObjectUrl(localKey) }))

  useEffect(() => {
    let cancelled = false
    if (!localKey) {
      setLoadedAsset({ localKey: undefined, url: '' })
      return
    }

    const cachedUrl = getCachedObjectUrl(localKey)
    setLoadedAsset({ localKey, url: cachedUrl })
    void acquireObjectUrl(localKey).then((url) => {
      if (!cancelled) setLoadedAsset({ localKey, url })
    })

    return () => {
      cancelled = true
      releaseObjectUrl(localKey)
    }
  }, [localKey])

  return loadedAsset.localKey === localKey
    ? loadedAsset.url
    : getCachedObjectUrl(localKey)
}
