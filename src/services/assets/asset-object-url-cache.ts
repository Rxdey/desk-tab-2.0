import { assetsRepository } from '@/data/repositories/assets.repository'

type CachedObjectUrl = {
  /** 已创建的 Object URL。 */
  url: string
  /** 同一资源共享的加载任务。 */
  loadPromise: Promise<string>
  /** 当前使用该地址的组件数量。 */
  referenceCount: number
  /** 延迟释放任务，允许预热、拖拽浮层和真实节点无缝交接。 */
  releaseTimer: ReturnType<typeof setTimeout> | null
}

export type AssetObjectUrlPreload = {
  /** 全部可用资源对应的临时地址。 */
  ready: Promise<string[]>
  /** 释放本次预读取持有的引用。 */
  release: () => void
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
    if (!result.success) {
      console.error('预读取本地资源失败', result.error)
      return ''
    }
    if (!result.data) {
      console.error('预读取的本地资源不存在', localKey)
      return ''
    }
    entry.url = URL.createObjectURL(result.data)
    return entry.url
  })
  objectUrlCache.set(localKey, entry)
  return entry
}

/** 获取已创建的 Object URL，不触发新的数据库读取。 */
export const getCachedAssetObjectUrl = (localKey?: string) =>
  localKey ? (objectUrlCache.get(localKey)?.url ?? '') : ''

/** 持有一个本地资源的 Object URL。 */
export const acquireAssetObjectUrl = (localKey: string) => {
  const entry = objectUrlCache.get(localKey) ?? createCacheEntry(localKey)
  if (entry.releaseTimer) {
    clearTimeout(entry.releaseTimer)
    entry.releaseTimer = null
  }
  entry.referenceCount += 1
  return entry.loadPromise
}

/** 释放一个本地资源的 Object URL。 */
export const releaseAssetObjectUrl = (localKey: string) => {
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

/** 在 UI 挂载前批量启动本地资源读取。 */
export const preloadAssetObjectUrls = (
  localKeys: string[],
): AssetObjectUrlPreload => {
  const uniqueLocalKeys = Array.from(new Set(localKeys.filter(Boolean)))
  const ready = Promise.all(
    uniqueLocalKeys.map(acquireAssetObjectUrl),
  ).then((urls) => urls.filter(Boolean))
  let released = false

  return {
    ready,
    release: () => {
      if (released) return
      released = true
      uniqueLocalKeys.forEach(releaseAssetObjectUrl)
    },
  }
}
