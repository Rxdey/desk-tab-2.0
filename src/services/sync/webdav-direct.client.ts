import type { WebDavConnectionConfig } from '@/lib/sync-core'

import {
  type RemoteStat,
  type WebDavClient,
  WebDavRequestError,
  type WebDavUploadOptions,
  type WebDavUploadResult,
} from './webdav-client.types'

const PROPFIND_BODY =
  '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/><d:getlastmodified/><d:getetag/><d:getcontenttype/></d:prop></d:propfind>'

const encodeBasicCredentials = (username: string, password: string) => {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary)
}

const normalizePathSegments = (path: string) => {
  const segments = path
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    throw new Error('WebDAV 路径不能包含相对路径片段')
  }
  return segments
}

const appendUrlSegments = (baseUrl: URL, segments: string[]) => {
  const url = new URL(baseUrl)
  const basePath = url.pathname.replace(/\/+$/, '')
  url.pathname = segments.length > 0
    ? `${basePath}/${segments.join('/')}`
    : `${basePath}/`
  url.search = ''
  url.hash = ''
  return url
}

const normalizeComparablePath = (value: string) => {
  try {
    return decodeURIComponent(value).replace(/\/+$/, '') || '/'
  } catch {
    return value.replace(/\/+$/, '') || '/'
  }
}

const getElementsByLocalName = (root: ParentNode, localName: string) =>
  Array.from(root.querySelectorAll('*')).filter(
    (element) => element.localName.toLowerCase() === localName,
  )

const getFirstText = (root: ParentNode, localName: string) =>
  getElementsByLocalName(root, localName)[0]?.textContent?.trim() ?? ''

const parseNumber = (value: string) => {
  const result = Number(value)
  return Number.isFinite(result) && result >= 0 ? result : 0
}

const parseMultiStatus = (xml: string, requestUrl: URL): RemoteStat[] => {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) {
    throw new Error('WebDAV 返回了无法解析的 XML')
  }

  return getElementsByLocalName(document, 'response').flatMap((response) => {
    const propstat = getElementsByLocalName(response, 'propstat').find((item) =>
      getFirstText(item, 'status').includes(' 200 '),
    )
    const propertyRoot = propstat
      ? getElementsByLocalName(propstat, 'prop')[0]
      : getElementsByLocalName(response, 'prop')[0]
    if (!propertyRoot) return []

    const href = getFirstText(response, 'href')
    if (!href) return []
    const itemUrl = new URL(href, requestUrl)
    const filename = normalizeComparablePath(itemUrl.pathname)
    const basename = filename.split('/').filter(Boolean).at(-1) ?? ''
    const resourceType = getElementsByLocalName(propertyRoot, 'resourcetype')[0]
    const isDirectory = resourceType
      ? getElementsByLocalName(resourceType, 'collection').length > 0
      : false

    return [{
      filename,
      basename,
      type: isDirectory ? 'directory' as const : 'file' as const,
      size: parseNumber(getFirstText(propertyRoot, 'getcontentlength')),
      lastmod: getFirstText(propertyRoot, 'getlastmodified'),
      etag: getFirstText(propertyRoot, 'getetag') || null,
      mime: getFirstText(propertyRoot, 'getcontenttype') || null,
    }]
  })
}

const getRequestErrorMessage = (status: number, statusText: string) => {
  const knownMessages: Record<number, string> = {
    401: 'WebDAV 用户名或密码不正确',
    403: 'WebDAV 账号没有所需权限',
    404: 'WebDAV 文件或目录不存在',
    405: 'WebDAV 服务不支持当前操作',
    409: 'WebDAV 目标目录或父目录不存在',
    412: 'WebDAV 远端版本已发生变化',
    423: 'WebDAV 目标文件已被锁定',
    507: 'WebDAV 存储空间不足',
  }
  return knownMessages[status] ??
    `WebDAV 请求失败（${status}${statusText ? ` ${statusText}` : ''}）`
}

/** Chrome 扩展 WebDAV 直连客户端，不经过 DeskTab 后端。 */
export class WebDavDirectClient implements WebDavClient {
  private readonly serverUrl: URL
  private readonly baseSegments: string[]
  private readonly authorization: string

  constructor(config: WebDavConnectionConfig) {
    this.serverUrl = new URL(config.server)
    if (
      this.serverUrl.protocol !== 'http:' &&
      this.serverUrl.protocol !== 'https:'
    ) {
      throw new Error('WebDAV 地址只支持 HTTP 或 HTTPS')
    }
    this.serverUrl.search = ''
    this.serverUrl.hash = ''
    this.baseSegments = normalizePathSegments(config.basePath)
    this.authorization = `Basic ${encodeBasicCredentials(config.username, config.password)}`
  }

  private createUrl(path: string) {
    return appendUrlSegments(this.serverUrl, [
      ...this.baseSegments,
      ...normalizePathSegments(path),
    ])
  }

  private async request(path: string, init: RequestInit) {
    const response = await fetch(this.createUrl(path), {
      ...init,
      cache: 'no-store',
      credentials: 'omit',
      headers: {
        Authorization: this.authorization,
        ...init.headers,
      },
    })
    if (!response.ok) {
      throw new WebDavRequestError(
        getRequestErrorMessage(response.status, response.statusText),
        response.status,
      )
    }
    return response
  }

  private async propfind(path: string, depth: '0' | '1') {
    const targetUrl = this.createUrl(path)
    const response = await fetch(targetUrl, {
      method: 'PROPFIND',
      headers: {
        Authorization: this.authorization,
        Depth: depth,
        'Content-Type': 'application/xml; charset=utf-8',
      },
      body: PROPFIND_BODY,
      cache: 'no-store',
      credentials: 'omit',
    })
    if (!response.ok && response.status !== 207) {
      throw new WebDavRequestError(
        getRequestErrorMessage(response.status, response.statusText),
        response.status,
      )
    }
    return {
      targetUrl,
      stats: parseMultiStatus(await response.text(), targetUrl),
    }
  }

  async exists(path: string) {
    try {
      await this.stat(path)
      return true
    } catch (error) {
      if (error instanceof WebDavRequestError && error.status === 404) {
        return false
      }
      throw error
    }
  }

  async list(path: string) {
    const { targetUrl, stats } = await this.propfind(path, '1')
    const targetPath = normalizeComparablePath(targetUrl.pathname)
    return stats.filter((stat) => stat.filename !== targetPath)
  }

  async stat(path: string) {
    const { targetUrl, stats } = await this.propfind(path, '0')
    const targetPath = normalizeComparablePath(targetUrl.pathname)
    const stat = stats.find((item) => item.filename === targetPath) ?? stats[0]
    if (!stat) throw new Error('WebDAV 未返回目标文件属性')
    return stat
  }

  async mkdir(path: string) {
    const segments = [
      ...this.baseSegments,
      ...normalizePathSegments(path),
    ]
    for (let index = 0; index < segments.length; index += 1) {
      const url = appendUrlSegments(this.serverUrl, segments.slice(0, index + 1))
      const response = await fetch(url, {
        method: 'MKCOL',
        headers: { Authorization: this.authorization },
        cache: 'no-store',
        credentials: 'omit',
      })
      if (response.ok || response.status === 405) continue
      throw new WebDavRequestError(
        getRequestErrorMessage(response.status, response.statusText),
        response.status,
      )
    }
  }

  async remove(path: string) {
    await this.request(path, { method: 'DELETE' })
  }

  async move(from: string, to: string) {
    const response = await fetch(this.createUrl(from), {
      method: 'MOVE',
      headers: {
        Authorization: this.authorization,
        Destination: this.createUrl(to).toString(),
        Overwrite: 'T',
      },
      cache: 'no-store',
      credentials: 'omit',
    })
    if (!response.ok) {
      throw new WebDavRequestError(
        getRequestErrorMessage(response.status, response.statusText),
        response.status,
      )
    }
  }

  download(path: string) {
    return this.request(path, { method: 'GET' })
  }

  async upload(
    path: string,
    body: BodyInit,
    options?: WebDavUploadOptions,
  ): Promise<WebDavUploadResult> {
    const headers: Record<string, string> = {
      'Content-Type': options?.contentType || 'application/octet-stream',
    }
    if (options?.ifMatch) headers['If-Match'] = options.ifMatch
    if (options?.ifNoneMatch) headers['If-None-Match'] = options.ifNoneMatch
    const response = await this.request(path, {
      method: 'PUT',
      headers,
      body,
    })
    return { ok: true, etag: response.headers.get('etag') }
  }
}
