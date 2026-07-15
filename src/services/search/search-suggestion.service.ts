const BAIDU_SUGGESTION_URL = 'https://suggestion.baidu.com/su'
const SUGGESTION_TIMEOUT_MS = 5000
const SUGGESTION_CACHE_TTL_MS = 60_000
const EXTENSION_PROTOCOL = 'chrome-extension:'
const BAIDU_JSONP_CALLBACK = '__deskTabBaiduSuggest'

type BaiduSuggestionPayload = {
  /** 原查询词。 */
  q?: string
  /** 搜索建议列表。 */
  s?: string[]
}

type JsonpCallback = (payload: BaiduSuggestionPayload) => void

type JsonpWindow = Window &
  typeof globalThis &
  Record<string, JsonpCallback | undefined>

type SuggestionCacheItem = {
  /** 缓存写入时间。 */
  at: number
  /** 建议结果。 */
  suggestions: string[]
}

const suggestionCache = new Map<string, SuggestionCacheItem>()

const getCachedSuggestions = (keyword: string) => {
  const cached = suggestionCache.get(keyword)
  if (!cached) return null
  if (Date.now() - cached.at > SUGGESTION_CACHE_TTL_MS) {
    suggestionCache.delete(keyword)
    return null
  }

  return cached.suggestions
}

/** 从百度返回的 JavaScript 文本中安全提取 s 数组，不执行远程代码。 */
const parseBaiduSuggestionText = (source: string) => {
  const propertyMatch = /\bs\s*:/.exec(source)
  if (!propertyMatch) return []

  const arrayStart = source.indexOf('[', propertyMatch.index + propertyMatch[0].length)
  if (arrayStart < 0) return []

  let depth = 0
  let inString = false
  let escaped = false
  for (let index = arrayStart; index < source.length; index += 1) {
    const character = source[index]
    if (inString) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') inString = false
      continue
    }

    if (character === '"') {
      inString = true
      continue
    }
    if (character === '[') depth += 1
    if (character !== ']') continue

    depth -= 1
    if (depth > 0) continue

    try {
      const parsed: unknown = JSON.parse(source.slice(arrayStart, index + 1))
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 8)
        : []
    } catch (error) {
      console.error('解析百度搜索建议失败', error)
      return []
    }
  }

  return []
}

/** 扩展页面通过 host_permissions 直接请求，避免 MV3 CSP 禁止远程 JSONP 脚本。 */
const requestBaiduByFetch = async (keyword: string) => {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), SUGGESTION_TIMEOUT_MS)

  try {
    const url = `${BAIDU_SUGGESTION_URL}?wd=${encodeURIComponent(
      keyword,
    )}&cb=${BAIDU_JSONP_CALLBACK}`
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) {
      throw new Error(`百度搜索建议响应异常：${response.status}`)
    }

    const responseBuffer = await response.arrayBuffer()
    const responseText = new TextDecoder('gbk').decode(responseBuffer)
    return parseBaiduSuggestionText(responseText)
  } catch (error) {
    console.error('百度搜索建议请求失败', keyword, error)
    return []
  } finally {
    window.clearTimeout(timeoutId)
  }
}

const requestBaiduJsonp = (keyword: string) =>
  new Promise<string[]>((resolve) => {
    const callbackName = `__deskTabBaiduSuggest_${Date.now()}_${Math.random()
      .toString(16)
      .slice(2)}`
    const script = document.createElement('script')
    const jsonpWindow = window as JsonpWindow
    let settled = false

    const cleanup = () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script)
      }
      delete jsonpWindow[callbackName]
    }

    const finish = (suggestions: string[]) => {
      if (settled) return
      settled = true
      window.clearTimeout(timeoutId)
      cleanup()
      resolve(suggestions)
    }

    const timeoutId = window.setTimeout(() => {
      finish([])
    }, SUGGESTION_TIMEOUT_MS)

    jsonpWindow[callbackName] = (payload) => {
      finish(Array.isArray(payload.s) ? payload.s.slice(0, 8) : [])
    }

    script.async = true
    script.onerror = () => {
      console.error('百度搜索建议请求失败', keyword)
      finish([])
    }
    script.src = `${BAIDU_SUGGESTION_URL}?wd=${encodeURIComponent(
      keyword,
    )}&cb=${callbackName}`
    document.body.appendChild(script)
  })

const requestBaiduSuggestions = (keyword: string) =>
  window.location.protocol === EXTENSION_PROTOCOL
    ? requestBaiduByFetch(keyword)
    : requestBaiduJsonp(keyword)

export const searchSuggestionService = {
  /** 获取搜索建议，失败时返回空数组，不阻断搜索框主流程。 */
  async getSuggestions(keyword: string) {
    const normalizedKeyword = keyword.trim()
    if (!normalizedKeyword) return []

    const cachedSuggestions = getCachedSuggestions(normalizedKeyword)
    if (cachedSuggestions) return cachedSuggestions

    const suggestions = await requestBaiduSuggestions(normalizedKeyword)
    suggestionCache.set(normalizedKeyword, {
      at: Date.now(),
      suggestions,
    })

    return suggestions
  },
}
