/** 后端支持的图标市场数据源。 */
export type IconMarketSource = 'wetab' | 'itab'

/** 校验本机持久化或控件返回的图标市场数据源。 */
export const isIconMarketSource = (value: string): value is IconMarketSource =>
  value === 'wetab' || value === 'itab'

/** 图标市场中的导航条目。 */
export type IconMarketItem = {
  /** 后端图标记录 ID。 */
  id: string
  /** 导航名称。 */
  name: string
  /** 导航目标地址。 */
  url: string
  /** 相对后端服务根地址的图标路径。 */
  icon: string
  /** 图标原始来源地址。 */
  iconUrl: string
  /** 导航说明。 */
  description: string
}

/** 图标市场分页数据。 */
export type IconMarketPage = {
  /** 当前页码。 */
  page: number
  /** 每页数量。 */
  pageSize: number
  /** 总条数。 */
  total: number
  /** 总页数。 */
  pages: number
  /** 当前页数据。 */
  list: IconMarketItem[]
}

/** 图标市场服务统一结果。 */
export type IconMarketResult<T> =
  { success: true; data: T } | { success: false; error: string }
