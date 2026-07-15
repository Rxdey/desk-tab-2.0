import type { WebDavConnectionConfig } from '@/lib/sync-core'
import { createBackendServiceUrl } from '@/store/modules/backend-service.store'

import {
  type RemoteStat,
  type WebDavClient,
  WebDavRequestError,
  type WebDavUploadOptions,
  type WebDavUploadResult,
} from './webdav-client.types'

type Envelope<T> = { code: number; msg: string; data: T }

const connectionHeaders = (config: WebDavConnectionConfig) => ({
  'x-wd-server': config.server,
  'x-wd-base': config.basePath,
  'x-wd-user': config.username,
  'x-wd-pass': config.password,
})

const readEnvelope = async <T>(response: Response): Promise<T> => {
  const body = (await response.json().catch(() => null)) as Envelope<T> | null
  if (!response.ok || !body || body.code !== 0) {
    throw new WebDavRequestError(body?.msg || `WebDAV 请求失败（${response.status}）`, response.status)
  }
  return body.data
}

/** DeskTab 后端 WebDAV 代理客户端，组件不得直接拼接请求。 */
export class WebDavProxyClient implements WebDavClient {
  private readonly backendOrigin: string
  private readonly config: WebDavConnectionConfig

  constructor(
    backendOrigin: string,
    config: WebDavConnectionConfig,
  ) {
    this.backendOrigin = backendOrigin
    this.config = config
  }

  private url(path: string, remotePath?: string) {
    const endpoint = path ? `api/webdav/${path}` : 'api/webdav'
    const url = new URL(createBackendServiceUrl(this.backendOrigin, endpoint))
    if (remotePath) url.searchParams.set('path', remotePath)
    return url.toString()
  }

  async exists(path: string) {
    const response = await fetch(this.url('exists', path), { headers: connectionHeaders(this.config) })
    return (await readEnvelope<{ exists: boolean }>(response)).exists
  }

  async list(path: string) {
    const response = await fetch(this.url('list', path), {
      headers: connectionHeaders(this.config),
    })
    return readEnvelope<RemoteStat[]>(response)
  }

  async stat(path: string) {
    const response = await fetch(this.url('stat', path), { headers: connectionHeaders(this.config) })
    return readEnvelope<RemoteStat>(response)
  }

  async mkdir(path: string) {
    const response = await fetch(this.url('mkdir'), {
      method: 'POST',
      headers: { ...connectionHeaders(this.config), 'content-type': 'application/json' },
      body: JSON.stringify({ path }),
    })
    await readEnvelope<{ ok: boolean }>(response)
  }

  async remove(path: string) {
    const response = await fetch(this.url('', path), { method: 'DELETE', headers: connectionHeaders(this.config) })
    await readEnvelope<{ ok: boolean }>(response)
  }

  async move(from: string, to: string) {
    const response = await fetch(this.url('move'), {
      method: 'POST',
      headers: { ...connectionHeaders(this.config), 'content-type': 'application/json' },
      body: JSON.stringify({ from, to }),
    })
    await readEnvelope<{ ok: boolean }>(response)
  }

  async download(path: string) {
    const response = await fetch(this.url('download', path), { headers: connectionHeaders(this.config) })
    if (!response.ok) throw new Error(`下载 WebDAV 文件失败（${response.status}）`)
    return response
  }

  async upload(
    path: string,
    body: BodyInit,
    options?: WebDavUploadOptions,
  ): Promise<WebDavUploadResult> {
    const headers: Record<string, string> = {
      ...connectionHeaders(this.config),
      'content-type': 'application/octet-stream',
      'x-wd-content-type': options?.contentType || 'application/octet-stream',
    }
    if (options?.ifMatch) headers['if-match'] = options.ifMatch
    if (options?.ifNoneMatch) headers['if-none-match'] = options.ifNoneMatch
    const response = await fetch(this.url('upload', path), { method: 'PUT', headers, body })
    return readEnvelope<{ ok: boolean; etag: string | null }>(response)
  }
}

export type { RemoteStat } from './webdav-client.types'
export { WebDavRequestError } from './webdav-client.types'
