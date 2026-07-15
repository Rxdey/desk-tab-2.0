import { type FormEvent, useEffect, useRef, useState } from 'react'

import {
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  type IconMarketItem,
  type IconMarketPage,
  type IconMarketResult,
  type IconMarketSource,
  createIconMarketAssetUrl,
  isIconMarketSource,
  listIconMarketItems,
} from '@/services/icon-market'
import { useBackendServiceStore } from '@/store/modules/backend-service.store'

type IconMarketPanelProps = {
  /** 创建模式添加导航，编辑模式替换当前导航。 */
  mode: 'create' | 'edit'
  /** 下载图标并提交到桌面。 */
  onApply: (item: IconMarketItem) => Promise<IconMarketResult<boolean>>
  /** 应用成功后关闭编辑器。 */
  onApplied: () => void
  /** 返回自定义编辑页。 */
  onBack: () => void
}

const PAGE_SIZE = 24
const ICON_MARKET_SOURCE_OPTIONS: Array<{
  value: IconMarketSource
  label: string
}> = [
  { value: 'wetab', label: 'WeTab' },
  { value: 'itab', label: 'iTab' },
]

const getNavigationHost = (value: string) => {
  try {
    return new URL(value).hostname.replace(/^www\./, '') || value
  } catch {
    return value
  }
}

/** 图标市场列表，负责查询、搜索、分页和操作反馈。 */
export const IconMarketPanel = ({
  mode,
  onApply,
  onApplied,
  onBack,
}: IconMarketPanelProps) => {
  const origin = useBackendServiceStore((state) => state.origin)
  const iconMarketSource = useBackendServiceStore(
    (state) => state.iconMarketSource,
  )
  const setIconMarketSource = useBackendServiceStore(
    (state) => state.setIconMarketSource,
  )
  const listContainerRef = useRef<HTMLDivElement | null>(null)
  const [draftKeyword, setDraftKeyword] = useState('')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<IconMarketPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [addedIds, setAddedIds] = useState<Set<string>>(() => new Set())
  const [applyingIds, setApplyingIds] = useState<Set<string>>(() => new Set())
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    listContainerRef.current?.scrollTo({ top: 0 })

    const run = async () => {
      const result = await listIconMarketItems({
        origin,
        page,
        pageSize: PAGE_SIZE,
        keyword,
        source: iconMarketSource,
      })
      if (cancelled) return
      setLoading(false)
      if (!result.success) {
        setData(null)
        setError(result.error)
        return
      }
      setData(result.data)
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [iconMarketSource, keyword, origin, page, reloadKey])

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPage(1)
    setKeyword(draftKeyword.trim())
  }

  const handleSourceChange = (value: string) => {
    if (!isIconMarketSource(value) || value === iconMarketSource) return
    if (!setIconMarketSource(value)) {
      setActionError('图标来源保存失败，请检查浏览器本机存储权限')
      return
    }
    setActionError('')
    setPage(1)
  }

  const handleApply = async (item: IconMarketItem) => {
    if (applyingIds.has(item.id)) return
    setApplyingIds((current) => new Set(current).add(item.id))
    setActionError('')
    const result = await onApply(item)
    setApplyingIds((current) => {
      const next = new Set(current)
      next.delete(item.id)
      return next
    })
    if (!result.success) {
      setActionError(result.error)
      return
    }
    if (mode === 'edit') {
      onApplied()
      return
    }
    setAddedIds((current) => new Set(current).add(item.id))
    window.setTimeout(() => {
      setAddedIds((current) => {
        const next = new Set(current)
        next.delete(item.id)
        return next
      })
    }, 1800)
  }

  return (
    <div className="bg-background flex h-full min-h-0 flex-col">
      <div className="border-border/60 shrink-0 border-b px-6 py-4">
        <form className="relative" onSubmit={handleSearch}>
          <Select onValueChange={handleSourceChange} value={iconMarketSource}>
            <SelectTrigger
              aria-label="切换图标来源"
              className="bg-background/75 hover:bg-background absolute top-1/2 left-1.5 z-10 !h-8 w-[92px] -translate-y-1/2 rounded-lg border-0 px-2.5 shadow-none"
              size="sm"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              align="start"
              className="z-[120] min-w-[112px]"
              position="popper"
            >
              {ICON_MARKET_SOURCE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            aria-label="搜索图标市场"
            autoComplete="off"
            className="bg-muted/55 focus-visible:bg-background h-11 rounded-xl border-transparent pr-20 pl-[108px] shadow-none transition-colors"
            onChange={(event) => setDraftKeyword(event.target.value)}
            placeholder="搜索网站或服务"
            value={draftKeyword}
          />
          {draftKeyword ? (
            <button
              aria-label="清空搜索"
              className="text-muted-foreground hover:bg-muted hover:text-foreground absolute top-1/2 right-11 flex size-7 -translate-y-1/2 items-center justify-center rounded-full transition-colors"
              onClick={() => {
                setDraftKeyword('')
                if (keyword) {
                  setKeyword('')
                  setPage(1)
                }
              }}
              type="button"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
          <button
            aria-label="搜索"
            className="bg-foreground text-background hover:bg-foreground/85 absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg transition-colors disabled:opacity-50"
            disabled={loading}
            type="submit"
          >
            {loading ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Search className="size-4" />
            )}
          </button>
        </form>

      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto px-6"
        ref={listContainerRef}
      >
        {error ? (
          <div className="grid h-full place-items-center py-10 text-center">
            <div className="max-w-sm">
              <div className="bg-destructive/10 text-destructive mx-auto flex size-11 items-center justify-center rounded-full">
                <span className="i-lucide-wifi-off text-xl" />
              </div>
              <div className="mt-4 text-sm font-medium">
                暂时无法连接图标市场
              </div>
              <div className="text-muted-foreground mt-1.5 text-sm leading-6">
                {error}
              </div>
              <div className="mt-5 flex justify-center gap-2">
                <Button
                  onClick={() => setReloadKey((value) => value + 1)}
                  size="sm"
                  type="button"
                >
                  <RefreshCw className="size-3.5" />
                  重新加载
                </Button>
                <Button
                  onClick={onBack}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  自定义添加
                </Button>
              </div>
              <div className="text-muted-foreground mt-4 text-xs">
                服务地址可在顶部“服务”入口中修改
              </div>
            </div>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-3 gap-x-6 max-md:grid-cols-2 max-sm:grid-cols-1">
            {Array.from({ length: 18 }, (_, index) => (
              <div
                className="border-border/45 flex items-center gap-3 border-b py-3.5"
                key={index}
              >
                <div className="bg-muted size-12 shrink-0 animate-pulse rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="bg-muted h-3.5 w-2/3 animate-pulse rounded-full" />
                  <div className="bg-muted/70 h-2.5 w-4/5 animate-pulse rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : data?.list.length ? (
          <div className="grid grid-cols-3 gap-x-7 max-md:grid-cols-2 max-sm:grid-cols-1">
            {data.list.map((item) => {
              const assetUrl = createIconMarketAssetUrl(origin, item.icon)
              const applying = applyingIds.has(item.id)
              return (
                <div
                  className="group border-border/30 hover:border-border/60 flex min-w-0 items-center gap-2.5 border-b py-3 transition-colors"
                  key={item.id}
                  title={item.description || item.name}
                >
                  <div className="bg-muted/55 flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl p-1.5 transition-transform duration-200 group-hover:scale-105">
                    {assetUrl ? (
                      <img
                        alt=""
                        className="size-full object-contain"
                        loading="lazy"
                        src={assetUrl}
                      />
                    ) : (
                      <span className="i-lucide-image-off text-muted-foreground text-lg" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {item.name}
                    </div>
                    <div className="text-muted-foreground mt-0.5 truncate text-xs">
                      {getNavigationHost(item.url)}
                    </div>
                  </div>
                  <Button
                    aria-label={`${mode === 'create' ? '添加' : '替换为'}${item.name}`}
                    className="h-7 shrink-0 rounded-md px-2.5 text-xs"
                    disabled={applying}
                    onClick={() => void handleApply(item)}
                    size="sm"
                    type="button"
                    variant={addedIds.has(item.id) ? 'secondary' : 'outline'}
                  >
                    {applying ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : addedIds.has(item.id) ? '已添加' : mode === 'create' ? '添加' : '替换'}
                  </Button>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="grid h-full place-items-center py-10 text-center">
            <div>
              <Search className="text-muted-foreground/50 mx-auto size-8" />
              <div className="mt-3 text-sm font-medium">没有找到相关导航</div>
              <button
                className="text-muted-foreground hover:text-foreground mt-1 text-xs transition-colors"
                onClick={() => {
                  setDraftKeyword('')
                  setKeyword('')
                  setPage(1)
                }}
                type="button"
              >
                清除搜索条件
              </button>
            </div>
          </div>
        )}
      </div>

      {actionError ? <div className="text-destructive border-border/60 border-t px-6 py-2 text-xs">{actionError}</div> : null}

      {data && !error ? (
        <div className="border-border/60 flex h-14 shrink-0 items-center justify-between border-t px-6">
          <span className="text-muted-foreground text-xs">
            共 {data.total.toLocaleString()} 个 · 第 {data.page}/{data.pages} 页
          </span>
          <div className="flex items-center gap-1">
            <Button
              aria-label="上一页"
              className="rounded-full"
              disabled={loading || page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-12 text-center text-xs font-medium">
              {data.page}
            </span>
            <Button
              aria-label="下一页"
              className="rounded-full"
              disabled={loading || page >= data.pages}
              onClick={() => setPage((value) => value + 1)}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
