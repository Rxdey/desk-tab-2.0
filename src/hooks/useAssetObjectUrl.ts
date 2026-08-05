import { useEffect, useState } from 'react'

import {
  acquireAssetObjectUrl,
  getCachedAssetObjectUrl,
  releaseAssetObjectUrl,
} from '@/services/assets/asset-object-url-cache'

/** 将 IndexedDB 中的 Blob 资源转换为浏览器可渲染的 Object URL。 */
export const useAssetObjectUrl = (localKey?: string) => {
  const [loadedAsset, setLoadedAsset] = useState<{
    localKey?: string
    url: string
  }>(() => ({ localKey, url: getCachedAssetObjectUrl(localKey) }))

  useEffect(() => {
    let cancelled = false
    if (!localKey) {
      setLoadedAsset({ localKey: undefined, url: '' })
      return
    }

    const cachedUrl = getCachedAssetObjectUrl(localKey)
    setLoadedAsset({ localKey, url: cachedUrl })
    void acquireAssetObjectUrl(localKey).then((url) => {
      if (!cancelled) setLoadedAsset({ localKey, url })
    })

    return () => {
      cancelled = true
      releaseAssetObjectUrl(localKey)
    }
  }, [localKey])

  return loadedAsset.localKey === localKey
    ? loadedAsset.url
    : getCachedAssetObjectUrl(localKey)
}
