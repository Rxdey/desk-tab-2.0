import { motion } from 'framer-motion'
import { Search, Settings2, X } from 'lucide-react'
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'

import { searchSuggestionService } from '@/services/search/search-suggestion.service'
import {
  flushDesktopProfilePersistence,
  useDesktopProfileStore,
} from '@/store/modules/desktop-profile.store'
import type { DesktopSearchBarConfig, SearchEngineItem } from '@/types/desktop'
import { cn } from '@/utils'

import { SearchEngineIcon } from './SearchEngineIcon'

const SUGGESTION_DEBOUNCE_MS = 200

type SearchBarProps = {
  /** 搜索框配置。 */
  config: DesktopSearchBarConfig
  /** 打开搜索引擎管理弹窗。 */
  onOpenEngineManager: () => void
}

type EngineCardWrapProps = {
  /** 名称。 */
  name?: string
  /** 子节点。 */
  children?: ReactNode
  /** 点击回调。 */
  onClick?: (event: MouseEvent<HTMLDivElement>) => void
  /** 提示标题。 */
  title?: string
}

type EngineCardProps = {
  /** 搜索引擎。 */
  engine: SearchEngineItem
  /** 点击选择。 */
  onClick?: (engine: SearchEngineItem) => void
  /** 隐藏引擎。 */
  onDelete?: (engine: SearchEngineItem) => void
}

type EnginePanelProps = {
  /** 是否展示。 */
  show: boolean
  /** 搜索引擎列表。 */
  engines: SearchEngineItem[]
  /** 选择引擎。 */
  onSelect: (engine: SearchEngineItem) => void
  /** 隐藏引擎。 */
  onDelete: (engine: SearchEngineItem) => void
  /** 打开管理面板。 */
  onOpenManager: () => void
}

type SuggestPanelProps = {
  /** 是否展示。 */
  show: boolean
  /** 候选词。 */
  items: string[]
  /** 当前高亮下标。 */
  activeIndex: number
  /** 选择并搜索。 */
  onPickAndSearch: (word: string) => void
  /** 只填充到输入框。 */
  onFillOnly: (word: string) => void
}

const normalizeOpenUrl = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return ''

  try {
    return new URL(trimmed).toString()
  } catch {
    try {
      return new URL(`https://${trimmed}`).toString()
    } catch {
      return ''
    }
  }
}

const isLikelyUrl = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed || /\s/.test(trimmed)) return false
  if (/^[a-z][a-z\d+\-.]*:\/\//i.test(trimmed)) return true

  return /^([\w-]+\.)+[\w-]{2,}(\/.*)?$/i.test(trimmed)
}

const createSearchUrl = (engine: SearchEngineItem, keyword: string) =>
  engine.url.replace('%s', encodeURIComponent(keyword))

const EngineCardWrap = ({
  name,
  children,
  onClick,
  title,
}: EngineCardWrapProps) => (
  <div
    className="relative flex cursor-pointer select-none flex-col items-center justify-center gap-1 px-1 py-1"
    onClick={onClick}
    title={title}
  >
    {children}
    {name ? (
      <div className="w-full truncate text-center text-[11px] text-foreground/90">
        {name}
      </div>
    ) : null}
  </div>
)

const EngineCard = ({ engine, onClick, onDelete }: EngineCardProps) => (
  <EngineCardWrap
    name={engine.name}
    onClick={() => onClick?.(engine)}
    title={engine.name}
  >
    <motion.div
      className="group flex flex-col items-center justify-center gap-1"
      initial="initial"
      variants={{
        hover: {},
        initial: {},
      }}
      whileHover="hover"
    >
      <div className="">
        <SearchEngineIcon
          className={cn("size-12 p-2 shadow-sm hover:shadow-lg",         {
          '!bg-background': engine.icon.background === 'transparent'
        },)}
          engine={engine}
        />
      </div>

      <motion.span
        className="absolute right-0 top-0 z-10 hidden size-4 items-center justify-center rounded-full bg-background text-foreground shadow-base hover:bg-background group-hover:flex"
        onClick={(event) => {
          event.stopPropagation()
          onDelete?.(engine)
        }}
        variants={{
          hover: {
            opacity: 1,
            scale: 1,
            transition: { duration: 0.2 },
            y: 0,
          },
          initial: { opacity: 0, scale: 0.8, y: -4 },
        }}
      >
        <span className="i-lucide-minus text-xs" />
      </motion.span>
    </motion.div>
  </EngineCardWrap>
)

const EnginePanel = ({
  show,
  engines,
  onSelect,
  onDelete,
  onOpenManager,
}: EnginePanelProps) => (
  <motion.div
    animate={{ height: show ? 'auto' : 0, opacity: 1 }}
    className="absolute left-0 top-[100%] mt-1 z-100 flex w-full overflow-hidden rounded-2xl bg-background/50 px-4 backdrop-blur-sm"
    exit={{ height: 0, opacity: 0 }}
    initial={{ height: 0, opacity: 0 }}
    transition={{ duration: 0.1 }}
  >
    <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(60px,1fr))] gap-2 py-4">
      {engines.map((engine) => (
        <EngineCard
          engine={engine}
          key={engine.id}
          onClick={onSelect}
          onDelete={engines.length > 1 ? onDelete : undefined}
        />
      ))}
      <EngineCardWrap
        name="管理"
        onClick={onOpenManager}
      >
        <div className="flex size-12 items-center justify-center rounded-lg bg-background p-2 text-muted-foreground hover:shadow-lg">
          <Settings2 className="size-5" />
        </div>
      </EngineCardWrap>
    </div>
  </motion.div>
)

const SuggestPanel = ({
  show,
  items,
  activeIndex,
  onPickAndSearch,
  onFillOnly,
}: SuggestPanelProps) => {
  if (!show || items.length === 0) return null

  return (
    <div
      className="absolute left-0 top-full mt-1 z-110 w-full overflow-hidden rounded-2xl bg-background/70 backdrop-blur-sm"
      data-desktop-wheel-lock
      onWheel={(event) => event.stopPropagation()}
    >
      <div
        className="search-suggestion-scroll max-h-70 overflow-y-auto p-2 no-scrollbar"
      >
        {items.map((word, index) => (
          <div
            className={cn(
              'grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-background/30',
              activeIndex === index && 'bg-background/30',
            )}
            key={`${word}-${index}`}
          >
            <button
              className="truncate text-left"
              onClick={() => onPickAndSearch(word)}
              onMouseDown={(event) => event.preventDefault()}
              title={word}
              type="button"
            >
              {word}
            </button>
            <button
              aria-label={`填充 ${word}`}
              className="cursor-pointer text-base leading-none text-foreground"
              onClick={() => onFillOnly(word)}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              <span className="i-solar-arrow-left-up-linear" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

/** 新标签页搜索框，结构和视觉对齐旧项目 SearchBar。 */
const SearchBarView = ({ config, onOpenEngineManager }: SearchBarProps) => {
  const searchEngines = useDesktopProfileStore((state) => state.profile.searchEngines)
  const setDefaultSearchEngine = useDesktopProfileStore(
    (state) => state.setDefaultSearchEngine,
  )
  const toggleSearchEngine = useDesktopProfileStore(
    (state) => state.toggleSearchEngine,
  )
  const [focused, setFocused] = useState(false)
  const [showEnginePanel, setShowEnginePanel] = useState(false)
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [suggestVisible, setSuggestVisible] = useState(false)
  const [activeSuggestIndex, setActiveSuggestIndex] = useState(-1)
  const [isComposing, setIsComposing] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const activeSuggestion =
    activeSuggestIndex >= 0 && activeSuggestIndex < suggestions.length
      ? suggestions[activeSuggestIndex]
      : null
  const displayedQuery = activeSuggestion ?? query

  const enabledEngines = useMemo(
    () => searchEngines.filter((engine) => engine.enabled),
    [searchEngines],
  )
  const currentEngine = useMemo(
    () =>
      enabledEngines.find((engine) => engine.id === config.engineId) ??
      enabledEngines[0] ??
      searchEngines[0],
    [config.engineId, enabledEngines, searchEngines],
  )

  const closeEnginePanel = useCallback(() => {
    setShowEnginePanel(false)
  }, [])

  const closeSuggestPanel = useCallback(() => {
    setSuggestVisible(false)
    setActiveSuggestIndex(-1)
  }, [])

  const runSearch = useCallback(
    (value: string) => {
      const keyword = value.trim()
      if (!keyword || !currentEngine) return

      const targetUrl = isLikelyUrl(keyword)
        ? normalizeOpenUrl(keyword)
        : createSearchUrl(currentEngine, keyword)
      if (!targetUrl) return

      closeEnginePanel()
      closeSuggestPanel()
      void flushDesktopProfilePersistence().then((success) => {
        if (!success) {
          console.error('桌面数据尚未保存，已取消搜索跳转', targetUrl)
          return
        }
        window.location.assign(targetUrl)
      })
    },
    [closeEnginePanel, closeSuggestPanel, currentEngine],
  )

  const handleSubmit = useCallback(
    (keyword?: string) => {
      runSearch(keyword ?? displayedQuery)
    },
    [displayedQuery, runSearch],
  )

  const handleFillOnly = useCallback((word: string) => {
    setQuery(word)
    setSuggestVisible(true)
    setActiveSuggestIndex(-1)
    inputRef.current?.focus()
  }, [])

  const handleClearQuery = () => {
    setQuery('')
    setSuggestions([])
    closeSuggestPanel()
    inputRef.current?.focus()
  }

  const handleSelectEngine = (engine: SearchEngineItem) => {
    setDefaultSearchEngine(engine.id)
    closeEnginePanel()
  }

  const handleDeleteEngine = (engine: SearchEngineItem) => {
    if (enabledEngines.length <= 1) return
    toggleSearchEngine(engine.id, false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isComposing) return

    if (event.key === 'ArrowDown') {
      if (!suggestVisible || suggestions.length === 0) return
      event.preventDefault()
      setActiveSuggestIndex((index) =>
        index + 1 >= suggestions.length ? 0 : index + 1,
      )
      return
    }

    if (event.key === 'ArrowUp') {
      if (!suggestVisible || suggestions.length === 0) return
      event.preventDefault()
      setActiveSuggestIndex((index) =>
        index - 1 < 0 ? suggestions.length - 1 : index - 1,
      )
      return
    }

    if (event.key === 'Escape') {
      closeEnginePanel()
      closeSuggestPanel()
      return
    }

    if (event.key !== 'Enter') return
    event.preventDefault()
    handleSubmit()
  }

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && containerRef.current?.contains(target)) return
      closeEnginePanel()
      closeSuggestPanel()
    }

    window.addEventListener('pointerdown', handlePointerDown, true)

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true)
    }
  }, [closeEnginePanel, closeSuggestPanel])

  useEffect(() => {
    const keyword = query.trim()
    if (!focused || !keyword || showEnginePanel || isLikelyUrl(keyword)) {
      setSuggestions([])
      setSuggestVisible(false)
      setActiveSuggestIndex(-1)
      return
    }

    // 原始输入始终作为第一项立即展示，远程建议只负责补充后续内容。
    setSuggestions([keyword])
    setSuggestVisible(true)
    setActiveSuggestIndex(-1)

    let cancelled = false
    const timer = window.setTimeout(() => {
      searchSuggestionService
        .getSuggestions(keyword)
        .then((nextSuggestions) => {
          if (cancelled) return
          const filteredSuggestions = nextSuggestions
            .map((item) => item.trim())
            .filter((item) => item && item !== keyword)
          const nextItems = Array.from(
            new Set([keyword, ...filteredSuggestions]),
          ).slice(0, 8)
          setSuggestions(nextItems)
          setSuggestVisible(true)
          setActiveSuggestIndex((index) =>
            index >= nextItems.length ? -1 : index,
          )
        })
        .catch((error: unknown) => {
          console.error('获取搜索建议失败', error)
          if (!cancelled) {
            setSuggestions([keyword])
            setSuggestVisible(true)
            setActiveSuggestIndex((index) => (index === 0 ? 0 : -1))
          }
        })
    }, SUGGESTION_DEBOUNCE_MS)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [focused, query, showEnginePanel])

  useEffect(() => {
    if (activeSuggestIndex < 0) return

    const input = inputRef.current
    if (!input) return
    const caretIndex = displayedQuery.length
    input.setSelectionRange(caretIndex, caretIndex)
  }, [activeSuggestIndex, displayedQuery])

  if (!config.visible) return null

  return (
    <div
      className="search-bar absolute left-1/2 z-20 -translate-x-1/2 text-primary transition-all"
      data-desktop-wheel-lock
      ref={containerRef}
      style={{
        top: `${config.topVh}vh`,
        width: `min(calc(100vw - 40px), ${config.width}px)`,
        height: config.height,
        borderRadius: config.radius,
      }}
    >
      <form
        className={cn(
          'flex h-full w-full items-center overflow-hidden rounded-[inherit] bg-background/40 text-foreground backdrop-blur-xl transition-all',
          focused && 'bg-background/80',
        )}
        onSubmit={(event) => {
          event.preventDefault()
          handleSubmit()
        }}
      >
        <div
          className="w-15 h-full flex items-center justify-center cursor-pointer gap-0.5 select-none hover:bg-background/10 pl-1"
          onClick={(event) => {
            event.stopPropagation()
            const nextShow = !showEnginePanel
            setShowEnginePanel(nextShow)
            if (nextShow) closeSuggestPanel()
          }}
        >
          <span className="pointer-events-none w-6">
            {currentEngine ? <SearchEngineIcon engine={currentEngine} className="size-6" /> : null}
          </span>
          <i className="i-lucide-chevron-down text-xs pointer-events-none"></i>
        </div>

        <div className="relative min-w-0 flex-1">
          <input
            aria-label="搜索"
            className={cn(
              'h-full w-full border-0 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground',
              query ? 'pr-20' : 'pr-11',
            )}
            onBlur={() => setFocused(false)}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveSuggestIndex(-1)
              if (showEnginePanel) closeEnginePanel()
            }}
            onCompositionEnd={() => setIsComposing(false)}
            onCompositionStart={() => setIsComposing(true)}
            onFocus={() => {
              closeEnginePanel()
              setFocused(true)
              if (query.trim()) setSuggestVisible(suggestions.length > 0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="搜索或输入网址"
            ref={inputRef}
            type="text"
            value={displayedQuery}
          />
          {query ? (
            <button
              aria-label="清空搜索内容"
              className="absolute right-11 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background/30 hover:text-foreground"
              onClick={handleClearQuery}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
          <button
            aria-label="搜索"
            className="absolute right-4 top-1/2 -translate-y-1/2 leading-0 text-foreground hover:text-foreground"
            onClick={() => handleSubmit()}
            type="button"
          >
            <Search className="size-5" />
          </button>
        </div>
      </form>

      <EnginePanel
        engines={enabledEngines}
        onDelete={handleDeleteEngine}
        onOpenManager={() => {
          closeEnginePanel()
          onOpenEngineManager()
        }}
        onSelect={handleSelectEngine}
        show={showEnginePanel}
      />

      <SuggestPanel
        activeIndex={activeSuggestIndex}
        items={suggestions}
        onFillOnly={handleFillOnly}
        onPickAndSearch={(word) => {
          setQuery(word)
          handleSubmit(word)
        }}
        show={suggestVisible && !showEnginePanel && suggestions.length > 0}
      />
    </div>
  )
}

export const SearchBar = memo(SearchBarView)

SearchBar.displayName = 'SearchBar'
