type ChromeTab = {
  /** 标签页标题。 */
  title?: string
  /** 标签页地址。 */
  url?: string
}

type ChromeExtensionApi = {
  runtime: {
    getURL: (path: string) => string
  }
  tabs: {
    query: (
      queryInfo: { active: boolean; currentWindow: boolean },
      callback: (tabs: ChromeTab[]) => void,
    ) => void
  }
}

const getChromeApi = () =>
  (globalThis as typeof globalThis & { chrome?: ChromeExtensionApi }).chrome

/** 读取 Popup 所在窗口的当前标签页。 */
export const queryActiveTab = () =>
  new Promise<ChromeTab>((resolve, reject) => {
    const chromeApi = getChromeApi()
    if (!chromeApi) {
      reject(new Error('当前环境不支持 Chrome 扩展 API'))
      return
    }
    chromeApi.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0]
      if (!tab) {
        reject(new Error('无法读取当前标签页'))
        return
      }
      resolve(tab)
    })
  })

/** 通过 Chrome favicon 缓存读取网站图标，不访问 DeskTab 后端。 */
export const loadChromeFavicon = async (pageUrl: string) => {
  const chromeApi = getChromeApi()
  if (!chromeApi) throw new Error('当前环境不支持 Chrome favicon API')

  const endpoint = new URL(chromeApi.runtime.getURL('/_favicon/'))
  endpoint.searchParams.set('pageUrl', pageUrl)
  endpoint.searchParams.set('size', '128')
  const response = await fetch(endpoint)
  if (!response.ok) {
    throw new Error(`网站图标读取失败（${response.status}）`)
  }
  const blob = await response.blob()
  if (!blob.size) throw new Error('网站没有可用图标')
  return blob
}
