import { z } from 'zod'

import { httpClient, normalizeHttpError } from '@/services/http'
import { createBackendServiceUrl } from '@/store/modules/backend-service.store'

import type {
  IconMarketPage,
  IconMarketResult,
  IconMarketSource,
} from './types'

const MAX_ICON_BYTES = 2 * 1024 * 1024
const GENERIC_MIME_TYPES = new Set([
  '',
  'application/octet-stream',
  'binary/octet-stream',
])
const MIME_BY_EXTENSION: Record<string, string> = {
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
}
const ALLOWED_MIME_TYPES = new Set(Object.values(MIME_BY_EXTENSION))
const UNSAFE_SVG_ELEMENTS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'audio',
  'video',
])

const iconMarketItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string(),
  icon: z.string(),
  iconUrl: z.string(),
  description: z.string(),
})

const iconMarketPageSchema = z.object({
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  pages: z.number(),
  list: z.array(iconMarketItemSchema),
})

const responseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({
    code: z.number(),
    msg: z.string(),
    data: dataSchema,
  })

const getExtension = (path: string) => {
  const cleanPath = path.split(/[?#]/, 1)[0]
  return cleanPath.includes('.')
    ? cleanPath.split('.').pop()?.toLowerCase() || ''
    : ''
}

const resolveIconMimeType = (blob: Blob, iconPath: string) => {
  const responseMimeType = blob.type.split(';', 1)[0].trim().toLowerCase()
  if (ALLOWED_MIME_TYPES.has(responseMimeType)) return responseMimeType
  if (!GENERIC_MIME_TYPES.has(responseMimeType)) return ''
  return MIME_BY_EXTENSION[getExtension(iconPath)] || ''
}

/** SVG 以图片方式渲染，但仍拒绝脚本、事件处理和外部资源引用。 */
const validateSvg = async (blob: Blob) => {
  const source = await blob.text()
  const document = new DOMParser().parseFromString(source, 'image/svg+xml')
  if (
    document.querySelector('parsererror') ||
    document.documentElement.localName !== 'svg'
  ) {
    return false
  }

  for (const element of Array.from(document.querySelectorAll('*'))) {
    if (UNSAFE_SVG_ELEMENTS.has(element.localName.toLowerCase())) return false
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase()
      const value = attribute.value.trim()
      if (name.startsWith('on') || /javascript:/i.test(value)) return false
      if (
        (name === 'href' || name === 'xlink:href') &&
        value &&
        !value.startsWith('#')
      ) {
        return false
      }
      if (
        name === 'style' &&
        /(?:@import|url\(\s*["']?(?:https?:|data:|\/\/))/i.test(value)
      ) {
        return false
      }
    }
  }

  return !/(?:@import|url\(\s*["']?(?:https?:|data:|\/\/))/i.test(source)
}

const validateIconPath = (iconPath: string) => {
  const normalizedPath = iconPath.replace(/\\/g, '/').replace(/^\/+/, '')
  if (
    !normalizedPath ||
    normalizedPath.includes('..') ||
    /^[a-z][a-z\d+.-]*:/i.test(normalizedPath)
  ) {
    return ''
  }
  return normalizedPath
}

/** 生成仅指向当前后端服务的市场图标预览地址。 */
export const createIconMarketAssetUrl = (origin: string, iconPath: string) => {
  const normalizedPath = validateIconPath(iconPath)
  return normalizedPath ? createBackendServiceUrl(origin, normalizedPath) : ''
}

const getFailureMessage = (error: unknown, fallback: string) => {
  const normalizedError = normalizeHttpError(error)
  console.error(fallback, normalizedError.cause)
  if (normalizedError.status)
    return `${fallback}（HTTP ${normalizedError.status}）`
  return normalizedError.message === 'Network Error'
    ? `${fallback}，请检查服务地址和后端运行状态`
    : normalizedError.message || fallback
}

/** 查询图标市场分页列表。 */
export const listIconMarketItems = async ({
  origin,
  page,
  pageSize,
  keyword,
  source,
}: {
  origin: string
  page: number
  pageSize: number
  keyword?: string
  source: IconMarketSource
}): Promise<IconMarketResult<IconMarketPage>> => {
  try {
    const response = await httpClient.get(
      createBackendServiceUrl(origin, '/api/icons'),
      {
        params: { page, pageSize, keyword: keyword || undefined, source },
      },
    )
    const parsed = responseSchema(iconMarketPageSchema).safeParse(response.data)
    if (!parsed.success || parsed.data.code !== 0) {
      console.error(
        '图标市场响应格式无效',
        parsed.success ? parsed.data : parsed.error,
      )
      return {
        success: false,
        error: parsed.success ? parsed.data.msg : '图标市场响应格式无效',
      }
    }
    return { success: true, data: parsed.data.data }
  } catch (error) {
    return {
      success: false,
      error: getFailureMessage(error, '加载图标市场失败'),
    }
  }
}

/** 测试后端图标服务是否可用。 */
export const testIconMarketConnection = async (
  origin: string,
  source: IconMarketSource = 'wetab',
): Promise<IconMarketResult<{ total: number }>> => {
  try {
    const response = await httpClient.get(
      createBackendServiceUrl(origin, '/api/icons/stats'),
      { params: { source } },
    )
    const parsed = responseSchema(z.object({ total: z.number() })).safeParse(
      response.data,
    )
    if (!parsed.success || parsed.data.code !== 0) {
      console.error(
        '后端服务测试响应格式无效',
        parsed.success ? parsed.data : parsed.error,
      )
      return {
        success: false,
        error: parsed.success ? parsed.data.msg : '服务响应格式无效',
      }
    }
    return { success: true, data: parsed.data.data }
  } catch (error) {
    return {
      success: false,
      error: getFailureMessage(error, '连接后端服务失败'),
    }
  }
}

/** 下载并校验市场图标，返回可安全存入 IndexedDB 的图片 Blob。 */
export const downloadIconMarketAsset = async (
  origin: string,
  iconPath: string,
): Promise<IconMarketResult<Blob>> => {
  const normalizedPath = validateIconPath(iconPath)
  if (!normalizedPath) return { success: false, error: '图标资源路径无效' }

  try {
    const response = await httpClient.get<Blob>(
      createBackendServiceUrl(origin, normalizedPath),
      { responseType: 'blob' },
    )
    const blob = response.data
    if (!blob.size || blob.size > MAX_ICON_BYTES) {
      return { success: false, error: '图标文件为空或超过 2MB 限制' }
    }

    const mimeType = resolveIconMimeType(blob, normalizedPath)
    if (!mimeType)
      return { success: false, error: '后端返回了不支持的图标格式' }
    const normalizedBlob =
      blob.type === mimeType ? blob : blob.slice(0, blob.size, mimeType)
    if (mimeType === 'image/svg+xml' && !(await validateSvg(normalizedBlob))) {
      return { success: false, error: 'SVG 图标包含不安全或不支持的内容' }
    }

    return { success: true, data: normalizedBlob }
  } catch (error) {
    return { success: false, error: getFailureMessage(error, '下载图标失败') }
  }
}
