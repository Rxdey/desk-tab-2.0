import type {
  WebDavAccessMode,
  WebDavConnectionConfig,
} from '@/lib/sync-core'

import { WebDavRequestError, type WebDavClient } from './webdav-client.types'
import { WebDavProxyClient } from './webdav.client'
import { WebDavDirectClient } from './webdav-direct.client'
import { WebDavSyncTransport } from './webdav.transport'

/** WebDAV 访问方式只由当前运行环境决定，不做失败后的隐式降级。 */
export const getWebDavAccessMode = (): WebDavAccessMode =>
  window.location.protocol === 'chrome-extension:' ? 'direct' : 'proxy'

export const createWebDavClient = (
  config: WebDavConnectionConfig,
  backendOrigin: string,
): WebDavClient =>
  getWebDavAccessMode() === 'direct'
    ? new WebDavDirectClient(config)
    : new WebDavProxyClient(backendOrigin, config)

export const createWebDavSyncTransport = (
  config: WebDavConnectionConfig,
  backendOrigin: string,
) => new WebDavSyncTransport(createWebDavClient(config, backendOrigin), config)

/** 使用当前环境对应客户端执行完整读写探针。 */
export const testWebDavConnection = async (
  backendOrigin: string,
  config: WebDavConnectionConfig,
): Promise<{
  accessMode: WebDavAccessMode
  writeMode: 'strict' | 'compatible'
}> => {
  const accessMode = getWebDavAccessMode()
  const client = createWebDavClient(config, backendOrigin)
  await client.mkdir('/')
  const probePath = `/.desktab-probe-${crypto.randomUUID()}.txt`
  try {
    const first = await client.upload(probePath, new Blob(['probe-1']), {
      ifNoneMatch: '*',
      contentType: 'text/plain',
    })
    const etag = first.etag ?? (await client.stat(probePath)).etag
    if (!etag) throw new Error('WebDAV 服务未返回 ETag，无法安全同步')
    await client.upload(probePath, new Blob(['probe-2']), {
      ifMatch: etag,
      contentType: 'text/plain',
    })

    let writeMode: 'strict' | 'compatible' = 'compatible'
    try {
      await client.upload(probePath, new Blob(['probe-invalid']), {
        ifMatch: '"desktab-invalid-etag"',
        contentType: 'text/plain',
      })
    } catch (error) {
      if (!(error instanceof WebDavRequestError) || error.status !== 412) {
        throw error
      }
      console.debug('WebDAV 已正确拒绝过期 ETag 写入', error)
      writeMode = 'strict'
    }
    if (writeMode === 'compatible') {
      // 服务忽略错误 ETag 时恢复探针内容，后续使用写前复核保护。
      await client.upload(probePath, new Blob(['probe-2']), {
        contentType: 'text/plain',
      })
    }
    const downloaded = await (await client.download(probePath)).text()
    if (downloaded !== 'probe-2') throw new Error('WebDAV 读写校验失败')
    return { accessMode, writeMode }
  } finally {
    if (await client.exists(probePath).catch(() => false)) {
      await client.remove(probePath)
    }
  }
}
