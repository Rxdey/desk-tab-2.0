/** WebDAV 远端条目属性。 */
export type RemoteStat = {
  filename: string
  basename: string
  type: 'file' | 'directory'
  size: number
  lastmod: string
  etag: string | null
  mime: string | null
}

export type WebDavUploadOptions = {
  ifMatch?: string
  ifNoneMatch?: string
  contentType?: string
}

export type WebDavUploadResult = {
  ok: boolean
  etag: string | null
}

export class WebDavRequestError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'WebDavRequestError'
    this.status = status
  }
}

/** WebDAV 底层访问契约，代理与扩展直连共享同一上层 transport。 */
export interface WebDavClient {
  exists(path: string): Promise<boolean>
  list(path: string): Promise<RemoteStat[]>
  stat(path: string): Promise<RemoteStat>
  mkdir(path: string): Promise<void>
  remove(path: string): Promise<void>
  move(from: string, to: string): Promise<void>
  download(path: string): Promise<Response>
  upload(
    path: string,
    body: BodyInit,
    options?: WebDavUploadOptions,
  ): Promise<WebDavUploadResult>
}
