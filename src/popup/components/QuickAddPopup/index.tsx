import {
  Check,
  Globe2,
  LoaderCircle,
  Palette,
  Type,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import ColorSwatchPicker from '@/components/ColorSwatchPicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { DEFAULT_ICON_INNER_RADIUS } from '@/constants/desktop'
import {
  loadChromeFavicon,
  queryActiveTab,
} from '@/extension/popup-api'
import {
  notifyDesktopProfileUpdated,
  requestDesktopProfileFlush,
} from '@/services/profile/profile-updates'
import {
  DEFAULT_SHORTCUT_ICON_BACKGROUND,
  DEFAULT_SHORTCUT_ICON_PADDING,
  getShortcutTextValue,
  inferShortcutNameFromUrl,
  normalizeShortcutUrl,
} from '@/lib/shortcut-core'
import {
  loadQuickAddDefaults,
  quickAddShortcut,
} from '@/services/quick-add/quick-add.service'
import { cn } from '@/utils'

type PopupIconSource = 'website' | 'text'

type PopupDraft = {
  /** 导航名称。 */
  title: string
  /** 导航地址。 */
  href: string
  /** 图标来源。 */
  iconSource: PopupIconSource
  /** 文字图标内容。 */
  textValue: string
  /** 图标背景色。 */
  background: string
  /** 图标内容边距。 */
  padding: number
  /** 图标内容内圆角。 */
  innerRadius: number
  /** 是否显示投影。 */
  shadow: boolean
  /** 是否跟随桌面全局圆角。 */
  followGlobalRadius: boolean
  /** 独立外圆角比例。 */
  radiusRatio: number
}

const COLOR_PRESETS = [
  '#ffffff',
  '#18181b',
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  'transparent',
] as const

const createDefaultDraft = (): PopupDraft => ({
  title: '',
  href: '',
  iconSource: 'text',
  textValue: '',
  background: DEFAULT_SHORTCUT_ICON_BACKGROUND,
  padding: DEFAULT_SHORTCUT_ICON_PADDING,
  innerRadius: DEFAULT_ICON_INNER_RADIUS,
  shadow: true,
  followGlobalRadius: true,
  radiusRatio: 0.5,
})

const getFaviconName = (href: string) => {
  try {
    return `${new URL(href).hostname || 'website'}-favicon.png`
  } catch {
    return 'website-favicon.png'
  }
}

/** Chrome 工具栏快捷添加导航 Popup。 */
export const QuickAddPopup = () => {
  const [draft, setDraft] = useState<PopupDraft>(createDefaultDraft)
  const [globalRadiusRatio, setGlobalRadiusRatio] = useState(0.5)
  const [faviconBlob, setFaviconBlob] = useState<Blob | null>(null)
  const [faviconPreviewUrl, setFaviconPreviewUrl] = useState('')
  const [faviconPageUrl, setFaviconPageUrl] = useState('')
  const [faviconLoading, setFaviconLoading] = useState(false)
  const [initializing, setInitializing] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const faviconPreviewRef = useRef('')
  const faviconRequestRef = useRef(0)

  const replaceFaviconPreview = useCallback((nextUrl: string) => {
    if (faviconPreviewRef.current) URL.revokeObjectURL(faviconPreviewRef.current)
    faviconPreviewRef.current = nextUrl
    setFaviconPreviewUrl(nextUrl)
  }, [])

  const refreshFavicon = useCallback(
    async (href: string, preferWebsite: boolean) => {
      const normalizedHref = normalizeShortcutUrl(href)
      if (!normalizedHref) {
        setFaviconBlob(null)
        setFaviconPageUrl('')
        replaceFaviconPreview('')
        setDraft((current) => ({ ...current, iconSource: 'text' }))
        return false
      }

      const requestId = faviconRequestRef.current + 1
      faviconRequestRef.current = requestId
      setFaviconLoading(true)
      try {
        const blob = await loadChromeFavicon(normalizedHref)
        if (requestId !== faviconRequestRef.current) return false
        const previewUrl = URL.createObjectURL(blob)
        replaceFaviconPreview(previewUrl)
        setFaviconBlob(blob)
        setFaviconPageUrl(normalizedHref)
        if (preferWebsite) {
          setDraft((current) => ({ ...current, iconSource: 'website' }))
        }
        return true
      } catch (faviconError) {
        console.error('读取当前网站图标失败', faviconError)
        if (requestId !== faviconRequestRef.current) return false
        setFaviconBlob(null)
        setFaviconPageUrl('')
        replaceFaviconPreview('')
        setDraft((current) => ({ ...current, iconSource: 'text' }))
        return false
      } finally {
        if (requestId === faviconRequestRef.current) setFaviconLoading(false)
      }
    },
    [replaceFaviconPreview],
  )

  useEffect(() => {
    void (async () => {
      try {
        const [tab, defaults] = await Promise.all([
          queryActiveTab(),
          loadQuickAddDefaults(),
        ])
        const href = tab.url || ''
        const normalizedHref = normalizeShortcutUrl(href)
        const title =
          tab.title?.trim() ||
          (normalizedHref ? inferShortcutNameFromUrl(normalizedHref) : '')
        if (defaults.success) {
          setGlobalRadiusRatio(defaults.data.globalRadiusRatio)
        } else {
          console.error('读取 Popup 桌面默认配置失败', defaults.error)
        }
        setDraft((current) => ({
          ...current,
          title,
          href,
          textValue: title.slice(0, 3),
          radiusRatio: defaults.success
            ? defaults.data.globalRadiusRatio
            : current.radiusRatio,
        }))
        if (normalizedHref) await refreshFavicon(normalizedHref, true)
      } catch (initializationError) {
        console.error('初始化快捷添加 Popup 失败', initializationError)
        setError(
          initializationError instanceof Error
            ? initializationError.message
            : '无法读取当前标签页',
        )
      } finally {
        setInitializing(false)
      }
    })()

    return () => {
      faviconRequestRef.current += 1
      if (faviconPreviewRef.current) {
        URL.revokeObjectURL(faviconPreviewRef.current)
      }
    }
  }, [refreshFavicon])

  const effectiveRadiusRatio = draft.followGlobalRadius
    ? globalRadiusRatio
    : draft.radiusRatio
  const previewRadius = `${Math.round(effectiveRadiusRatio * 100)}%`
  const previewText = getShortcutTextValue(draft.title, draft.textValue)
  const canUseWebsiteIcon = !!faviconBlob && !!faviconPreviewUrl

  const handleHrefBlur = async () => {
    const normalizedHref = normalizeShortcutUrl(draft.href)
    if (!normalizedHref) {
      setError('请输入有效网址')
      return
    }
    setDraft((current) => ({ ...current, href: normalizedHref }))
    setError('')
    await refreshFavicon(normalizedHref, false)
  }

  const handleSave = async () => {
    if (saving) return
    setSaving(true)
    setError('')
    setSuccessMessage('')
    const normalizedHref = normalizeShortcutUrl(draft.href)
    if (!normalizedHref) {
      setError('请输入有效网址')
      setSaving(false)
      return
    }

    let activeFaviconBlob = faviconBlob
    if (
      draft.iconSource === 'website' &&
      normalizedHref !== faviconPageUrl
    ) {
      try {
        activeFaviconBlob = await loadChromeFavicon(normalizedHref)
      } catch (faviconError) {
        console.error('保存前刷新网站图标失败', faviconError)
        setError('网站图标已失效，请改用文字图标')
        setDraft((current) => ({ ...current, iconSource: 'text' }))
        setSaving(false)
        return
      }
    }

    await requestDesktopProfileFlush()
    const result = await quickAddShortcut({
      title: draft.title,
      href: draft.href,
      iconDraft: {
        title: draft.title,
        iconSource: draft.iconSource === 'website' ? 'upload' : 'text',
        textValue: draft.textValue,
        onlineIconUrl: '',
        background: draft.background,
        padding: draft.padding,
        innerRadius: draft.innerRadius,
        shadow: draft.shadow,
      },
      followGlobalRadius: draft.followGlobalRadius,
      radiusRatio: draft.radiusRatio,
      faviconBlob:
        draft.iconSource === 'website'
          ? activeFaviconBlob ?? undefined
          : undefined,
      faviconName: getFaviconName(draft.href),
    })
    if (!result.success) {
      setError(result.error)
      setSaving(false)
      return
    }

    notifyDesktopProfileUpdated(result.panelId, 'quick-add')
    setSuccessMessage(
      result.createdPanel
        ? `已添加并创建 ${result.panelName}`
        : `已添加到 ${result.panelName}`,
    )
    window.setTimeout(() => window.close(), 850)
  }

  const sourceOptions = useMemo(
    () => [
      {
        id: 'website' as const,
        label: '网站图标',
        icon: Globe2,
        disabled: !canUseWebsiteIcon,
      },
      { id: 'text' as const, label: '文字图标', icon: Type, disabled: false },
    ],
    [canUseWebsiteIcon],
  )

  return (
    <main className="flex h-[600px] w-[380px] flex-col overflow-hidden bg-background text-foreground">
      <header className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
        <div
          className={cn(
            'flex size-12 shrink-0 items-center justify-center overflow-hidden border border-border/70 text-lg font-semibold',
            draft.shadow && 'shadow-md shadow-black/15',
          )}
          style={{
            background: draft.background,
            borderRadius: previewRadius,
            padding: draft.padding / 2,
          }}
        >
          <span
            className="flex size-full items-center justify-center overflow-hidden"
            style={{ borderRadius: draft.innerRadius / 2 }}
          >
            {draft.iconSource === 'website' && faviconPreviewUrl ? (
              <img
                alt="网站图标预览"
                className="size-full object-contain"
                src={faviconPreviewUrl}
              />
            ) : (
              previewText
            )}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">
            {draft.title || '添加导航'}
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            预览并保存到 DeskTab
          </div>
        </div>
        <Palette className="size-4 text-muted-foreground" />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {initializing ? (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
            正在读取当前页面
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="popup-title">名称</Label>
              <Input
                className="h-10 rounded-xl"
                id="popup-title"
                maxLength={64}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    title: event.target.value,
                  }))
                }
                value={draft.title}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="popup-href">网址</Label>
              <Input
                className="h-10 rounded-xl"
                id="popup-href"
                onBlur={() => void handleHrefBlur()}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    href: event.target.value,
                  }))
                }
                value={draft.href}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/55 p-1">
              {sourceOptions.map((option) => {
                const Icon = option.icon
                return (
                  <button
                    className={cn(
                      'flex h-9 items-center justify-center gap-2 rounded-lg text-sm transition-colors',
                      draft.iconSource === option.id
                        ? 'bg-background font-medium shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                      option.disabled && 'cursor-not-allowed opacity-45',
                    )}
                    disabled={option.disabled}
                    key={option.id}
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        iconSource: option.id,
                      }))
                    }
                    type="button"
                  >
                    {faviconLoading && option.id === 'website' ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Icon className="size-4" />
                    )}
                    {option.label}
                  </button>
                )
              })}
            </div>

            {draft.iconSource === 'text' ? (
              <div className="grid grid-cols-[1fr_104px] items-end gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="popup-text">文字内容</Label>
                  <Input
                    className="h-10 rounded-xl"
                    id="popup-text"
                    maxLength={3}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        textValue: event.target.value,
                      }))
                    }
                    value={draft.textValue}
                  />
                </div>
                <div className="pb-2 text-right text-xs text-muted-foreground">
                  最多 3 个字符
                </div>
              </div>
            ) : null}

            <section className="rounded-2xl border border-border/75 p-3">
              <Label>背景颜色</Label>
              <ColorSwatchPicker
                className="mt-2 gap-1.5"
                onChange={(background) =>
                  setDraft((current) => ({ ...current, background }))
                }
                presetColors={COLOR_PRESETS}
                value={draft.background}
              />
            </section>

            <section className="grid gap-3 rounded-2xl border border-border/75 p-3">
              <div className="flex items-center justify-between">
                <Label>简易外观</Label>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  阴影
                  <Switch
                    checked={draft.shadow}
                    onCheckedChange={(shadow) =>
                      setDraft((current) => ({ ...current, shadow }))
                    }
                    size="sm"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>外圆角</span>
                <label className="flex items-center gap-2">
                  跟随全局
                  <Switch
                    checked={draft.followGlobalRadius}
                    onCheckedChange={(followGlobalRadius) =>
                      setDraft((current) => ({
                        ...current,
                        followGlobalRadius,
                        radiusRatio: followGlobalRadius
                          ? globalRadiusRatio
                          : current.radiusRatio,
                      }))
                    }
                    size="sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-[58px_1fr_36px] items-center gap-2 text-xs text-muted-foreground">
                <span>圆角</span>
                <Slider
                  disabled={draft.followGlobalRadius}
                  max={50}
                  onValueChange={([value = 0]) =>
                    setDraft((current) => ({
                      ...current,
                      radiusRatio: value / 100,
                    }))
                  }
                  step={1}
                  value={[Math.round(effectiveRadiusRatio * 100)]}
                />
                <span className="text-right tabular-nums">
                  {Math.round(effectiveRadiusRatio * 100)}%
                </span>

                <span>内边距</span>
                <Slider
                  max={24}
                  onValueChange={([padding = 0]) =>
                    setDraft((current) => ({ ...current, padding }))
                  }
                  step={1}
                  value={[draft.padding]}
                />
                <span className="text-right tabular-nums">{draft.padding}px</span>

                <span>内圆角</span>
                <Slider
                  max={24}
                  onValueChange={([innerRadius = 0]) =>
                    setDraft((current) => ({ ...current, innerRadius }))
                  }
                  step={1}
                  value={[draft.innerRadius]}
                />
                <span className="text-right tabular-nums">
                  {draft.innerRadius}px
                </span>
              </div>
            </section>
          </div>
        )}
      </div>

      <footer className="border-t border-border/70 bg-background/95 px-4 py-3 backdrop-blur">
        {error ? (
          <div className="mb-2 text-xs text-destructive">{error}</div>
        ) : null}
        {successMessage ? (
          <div className="mb-2 flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
            <Check className="size-3.5" />
            {successMessage}
          </div>
        ) : null}
        <Button
          className="h-10 w-full rounded-xl"
          disabled={
            initializing || faviconLoading || saving || !!successMessage
          }
          onClick={() => void handleSave()}
        >
          {saving ? <LoaderCircle className="size-4 animate-spin" /> : null}
          {saving ? '正在保存' : '保存到 DeskTab'}
        </Button>
      </footer>
    </main>
  )
}
