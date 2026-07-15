import { describe, expect, it } from 'vitest'

import { restoreSyncAssetMimeType } from './asset'

describe('restoreSyncAssetMimeType', () => {
  it('使用清单类型恢复被 WebDAV 标记为二进制流的 SVG', async () => {
    const source = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], {
      type: 'application/octet-stream',
    })

    const restored = restoreSyncAssetMimeType(source, 'image/svg+xml')

    expect(restored.type).toBe('image/svg+xml')
    expect(await restored.text()).toBe(await source.text())
  })

  it('响应类型与清单一致时复用原 Blob', () => {
    const source = new Blob(['webp'], { type: 'image/webp' })

    expect(restoreSyncAssetMimeType(source, 'image/webp')).toBe(source)
  })
})
