import { create } from 'zustand'

import {
  type IconMarketSource,
  isIconMarketSource,
} from '@/services/icon-market/types'

export const DEFAULT_BACKEND_SERVICE_ORIGIN = 'http://localhost:3000'

const BACKEND_SERVICE_STORAGE_KEY = 'desk-tab-backend-service-origin'
const ICON_MARKET_SOURCE_STORAGE_KEY = 'desk-tab-icon-market-source'
export const DEFAULT_ICON_MARKET_SOURCE: IconMarketSource = 'wetab'

/** 规范化后端服务地址，仅接受 HTTP(S)，并移除查询参数与末尾斜杠。 */
export const normalizeBackendServiceOrigin = (value: string) => {
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    url.search = ''
    url.hash = ''
    return url.toString().replace(/\/$/, '')
  } catch {
    return ''
  }
}

/** 将服务地址和接口相对路径安全拼接。 */
export const createBackendServiceUrl = (origin: string, path: string) =>
  `${origin.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`

const readPersistedOrigin = () => {
  if (typeof localStorage === 'undefined') return DEFAULT_BACKEND_SERVICE_ORIGIN

  try {
    return (
      normalizeBackendServiceOrigin(
        localStorage.getItem(BACKEND_SERVICE_STORAGE_KEY) || '',
      ) || DEFAULT_BACKEND_SERVICE_ORIGIN
    )
  } catch (error) {
    console.error('读取后端服务地址失败', error)
    return DEFAULT_BACKEND_SERVICE_ORIGIN
  }
}

/** 读取当前设备上次选择的图标市场来源。 */
const readPersistedIconSource = (): IconMarketSource => {
  if (typeof localStorage === 'undefined') return DEFAULT_ICON_MARKET_SOURCE

  try {
    const source = localStorage.getItem(ICON_MARKET_SOURCE_STORAGE_KEY) || ''
    return isIconMarketSource(source) ? source : DEFAULT_ICON_MARKET_SOURCE
  } catch (error) {
    console.error('读取图标市场来源失败', error)
    return DEFAULT_ICON_MARKET_SOURCE
  }
}

type BackendServiceStore = {
  /** 当前设备使用的后端服务地址。 */
  origin: string
  /** 当前设备使用的图标市场来源。 */
  iconMarketSource: IconMarketSource
  /** 保存当前设备的后端服务地址。 */
  setOrigin: (origin: string) => boolean
  /** 保存当前设备使用的图标市场来源。 */
  setIconMarketSource: (source: IconMarketSource) => boolean
  /** 恢复默认本地服务地址。 */
  resetOrigin: () => void
}

/** 后端服务地址属于设备配置，不进入桌面 Profile 与备份。 */
export const useBackendServiceStore = create<BackendServiceStore>((set) => ({
  origin: readPersistedOrigin(),
  iconMarketSource: readPersistedIconSource(),
  setOrigin: (origin) => {
    const normalizedOrigin = normalizeBackendServiceOrigin(origin)
    if (!normalizedOrigin) return false

    try {
      localStorage.setItem(BACKEND_SERVICE_STORAGE_KEY, normalizedOrigin)
      set({ origin: normalizedOrigin })
      return true
    } catch (error) {
      console.error('保存后端服务地址失败', error)
      return false
    }
  },
  setIconMarketSource: (source) => {
    if (!isIconMarketSource(source)) return false

    try {
      localStorage.setItem(ICON_MARKET_SOURCE_STORAGE_KEY, source)
      set({ iconMarketSource: source })
      return true
    } catch (error) {
      console.error('保存图标市场来源失败', error)
      return false
    }
  },
  resetOrigin: () => {
    try {
      localStorage.removeItem(BACKEND_SERVICE_STORAGE_KEY)
      set({ origin: DEFAULT_BACKEND_SERVICE_ORIGIN })
    } catch (error) {
      console.error('恢复默认后端服务地址失败', error)
    }
  },
}))
