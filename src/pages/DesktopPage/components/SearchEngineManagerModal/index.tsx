import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'

import ColorSwatchPicker from '@/components/ColorSwatchPicker'
import { AppModal } from '@/components/common/AppModal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { assetsRepository } from '@/data/repositories/assets.repository'
import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl'
import { useDesktopProfileStore } from '@/store/modules/desktop-profile.store'
import type { DesktopIconConfig, SearchEngineItem } from '@/types/desktop'
import { cn } from '@/utils'

import {
  IconCropperModal,
  type IconCropperConfirmPayload,
} from '../IconCropperModal'
import { DesktopIconGlyph, isImageIconConfig } from '../DesktopIconGlyph'
import { SearchEngineIcon } from '../SearchEngineIcon'

type SearchEngineManagerPage = 'list' | 'custom'
type SearchEngineIconSourceTab = 'text' | 'upload' | 'url'

type SearchEngineDraft = {
  /** 搜索引擎名称。 */
  name: string
  /** 搜索地址模板。 */
  url: string
  /** 图标背景色。 */
  background: string
  /** 图标来源。 */
  iconSource: SearchEngineIconSourceTab
  /** 文字图标。 */
  textValue: string
  /** 在线图标地址。 */
  onlineIconUrl: string
}

type PendingUpload = {
  /** 待保存 Blob。 */
  blob: Blob
  /** 文件名。 */
  name: string
  /** 本地预览地址。 */
  previewUrl: string
}

type CropperSource = {
  /** 裁剪源地址。 */
  src: string
  /** 文件名。 */
  name: string
}

type SearchEngineManagerModalProps = {
  /** 是否打开。 */
  open: boolean
  /** 关闭弹窗。 */
  onClose: () => void
}

const DEFAULT_ENGINE_BACKGROUND = 'transparent'
const DEFAULT_ENGINE_COLOR = '#ffffff'
const DEFAULT_ENGINE_RADIUS = 14
const ENGINE_COLOR_PRESETS = [
  '#ffffff',
  '#000000',
  '#2563eb',
  '#ea4335',
  '#de5833',
  '#2932e1',
  '#10b981',
  '#8b5cf6',
  '#111827',
  'transparent',
] as const
const NAV_ITEMS = [
  { value: 'list', label: '引擎列表' },
  { value: 'custom', label: '自定义引擎' },
] satisfies Array<{ value: SearchEngineManagerPage; label: string }>

const createSearchEngineId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `engine-${crypto.randomUUID()}`
  }

  return `engine-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

const normalizeUrl = (value: string) => {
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

const getTextValue = (name: string, fallback?: string) => {
  const text = fallback?.trim() || name.trim()
  return text.slice(0, 3) || '?'
}

const createDefaultDraft = (): SearchEngineDraft => ({
  name: '',
  url: '',
  background: DEFAULT_ENGINE_BACKGROUND,
  iconSource: 'text',
  textValue: '',
  onlineIconUrl: '',
})

const getDraftFromEngine = (engine: SearchEngineItem): SearchEngineDraft => {
  const iconSource: SearchEngineIconSourceTab =
    engine.icon.source === 'upload'
      ? 'upload'
      : engine.icon.source === 'url' || engine.icon.source === 'favicon'
        ? 'url'
        : 'text'

  return {
    name: engine.name,
    url: engine.url,
    background: engine.icon.background || DEFAULT_ENGINE_BACKGROUND,
    iconSource,
    textValue: engine.icon.source === 'text' ? engine.icon.value : '',
    onlineIconUrl: iconSource === 'url' ? engine.icon.value : '',
  }
}

const createIconConfig = ({
  draft,
  localKey,
  baseIcon,
}: {
  draft: SearchEngineDraft
  localKey?: string
  baseIcon?: DesktopIconConfig
}): DesktopIconConfig => {
  const commonIcon = {
    color: baseIcon?.color || DEFAULT_ENGINE_COLOR,
    background: draft.background,
    radius: baseIcon?.radius ?? DEFAULT_ENGINE_RADIUS,
  }

  if (draft.iconSource === 'upload') {
    return {
      ...commonIcon,
      source: 'upload',
      value: '',
      localKey,
    }
  }

  if (draft.iconSource === 'url') {
    return {
      ...commonIcon,
      source: 'url',
      value: normalizeUrl(draft.onlineIconUrl),
    }
  }

  return {
    ...commonIcon,
    source: 'text',
    value: getTextValue(draft.name, draft.textValue),
  }
}

const EnginePreview = ({
  engine,
  previewUrl,
}: {
  /** 预览引擎。 */
  engine: SearchEngineItem
  /** 临时上传预览地址。 */
  previewUrl?: string
}) => {
  const isImageIcon = isImageIconConfig(engine.icon)

  return (
    <div className="aspect-square w-36 rounded-2xl border border-border bg-background p-2">
      <div className="alpha-bg size-full overflow-hidden rounded-xl">
        <div
          className="flex size-full items-center justify-center overflow-hidden rounded-xl"
          style={{
            background: engine.icon.background,
            color: engine.icon.color,
          }}
        >
          <span
            className="flex size-full items-center justify-center overflow-hidden"
            style={{ borderRadius: Math.max(0, (engine.icon.radius ?? DEFAULT_ENGINE_RADIUS) - 4) }}
          >
            {previewUrl ? (
              <img
                alt={engine.name}
                className="size-full object-contain"
                draggable={false}
                src={previewUrl}
              />
            ) : (
              <DesktopIconGlyph
                className={isImageIcon ? 'size-full' : 'size-[72%]'}
                icon={engine.icon}
                title={engine.name}
              />
            )}
          </span>
        </div>
      </div>
    </div>
  )
}

/** 搜索引擎管理弹窗。 */
export const SearchEngineManagerModal = ({
  open,
  onClose,
}: SearchEngineManagerModalProps) => {
  const profile = useDesktopProfileStore((state) => state.profile)
  const setDefaultSearchEngine = useDesktopProfileStore(
    (state) => state.setDefaultSearchEngine,
  )
  const addSearchEngine = useDesktopProfileStore((state) => state.addSearchEngine)
  const updateSearchEngine = useDesktopProfileStore(
    (state) => state.updateSearchEngine,
  )
  const removeSearchEngine = useDesktopProfileStore(
    (state) => state.removeSearchEngine,
  )
  const toggleSearchEngine = useDesktopProfileStore(
    (state) => state.toggleSearchEngine,
  )
  const resetSearchEngines = useDesktopProfileStore(
    (state) => state.resetSearchEngines,
  )
  const [page, setPage] = useState<SearchEngineManagerPage>('list')
  const [editingEngineId, setEditingEngineId] = useState<string | null>(null)
  const [draft, setDraft] = useState<SearchEngineDraft>(() => createDefaultDraft())
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null)
  const [cropperOpen, setCropperOpen] = useState(false)
  const [cropperSource, setCropperSource] = useState<CropperSource | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const uploadModeRef = useRef<'crop' | 'direct'>('crop')
  const pendingPreviewUrlRef = useRef<string | null>(null)
  const cropperSourceUrlRef = useRef<string | null>(null)

  const editingEngine = useMemo(
    () =>
      editingEngineId
        ? profile.searchEngines.find((engine) => engine.id === editingEngineId) ?? null
        : null,
    [editingEngineId, profile.searchEngines],
  )
  const enabledCount = useMemo(
    () => profile.searchEngines.filter((engine) => engine.enabled).length,
    [profile.searchEngines],
  )
  const editingLocalKey =
    editingEngine?.icon.source === 'upload' ? editingEngine.icon.localKey : undefined
  const existingUploadUrl = useAssetObjectUrl(
    draft.iconSource === 'upload' && !pendingUpload ? editingLocalKey : undefined,
  )

  const clearPendingPreviewUrl = () => {
    if (!pendingPreviewUrlRef.current) return
    URL.revokeObjectURL(pendingPreviewUrlRef.current)
    pendingPreviewUrlRef.current = null
  }

  const clearCropperSourceUrl = () => {
    if (!cropperSourceUrlRef.current) return
    URL.revokeObjectURL(cropperSourceUrlRef.current)
    cropperSourceUrlRef.current = null
  }

  const clearPendingUpload = () => {
    clearPendingPreviewUrl()
    setPendingUpload(null)
  }

  const resetDraft = () => {
    clearPendingUpload()
    clearCropperSourceUrl()
    setCropperOpen(false)
    setCropperSource(null)
    setError('')
    setNotice('')
    setDraft(editingEngine ? getDraftFromEngine(editingEngine) : createDefaultDraft())
  }

  const openCreatePage = () => {
    setEditingEngineId(null)
    setPage('custom')
    setDraft(createDefaultDraft())
    clearPendingUpload()
    clearCropperSourceUrl()
    setError('')
    setNotice('')
  }

  const openEditPage = (engine: SearchEngineItem) => {
    if (engine.readonly) return
    setEditingEngineId(engine.id)
    setPage('custom')
    setDraft(getDraftFromEngine(engine))
    clearPendingUpload()
    clearCropperSourceUrl()
    setError('')
    setNotice('')
  }

  useEffect(() => {
    if (!open) return
    setPage('list')
    setEditingEngineId(null)
    setDraft(createDefaultDraft())
    clearPendingUpload()
    clearCropperSourceUrl()
    setError('')
    setNotice('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(
    () => () => {
      clearPendingPreviewUrl()
      clearCropperSourceUrl()
    },
    [],
  )

  const previewIcon = useMemo(
    () =>
      createIconConfig({
        draft,
        localKey: editingLocalKey,
        baseIcon: editingEngine?.icon,
      }),
    [draft, editingEngine?.icon, editingLocalKey],
  )
  const previewEngine: SearchEngineItem = {
    id: editingEngine?.id ?? 'engine-preview',
    name: draft.name || '搜索引擎',
    url: draft.url || 'https://example.com/search?q=%s',
    icon: previewIcon,
    enabled: true,
    createdAt: editingEngine?.createdAt ?? 0,
    updatedAt: editingEngine?.updatedAt ?? 0,
  }
  const previewUrl =
    draft.iconSource === 'upload'
      ? pendingUpload?.previewUrl || existingUploadUrl
      : draft.iconSource === 'url'
        ? normalizeUrl(draft.onlineIconUrl)
        : ''

  const handleSourceChange = (value: string) => {
    const nextSource = value as SearchEngineIconSourceTab
    setDraft((currentDraft) => ({
      ...currentDraft,
      iconSource: nextSource,
    }))
    setError('')
    setNotice('')

    if (nextSource !== 'upload') {
      clearPendingUpload()
      clearCropperSourceUrl()
      setCropperOpen(false)
      setCropperSource(null)
    }
  }

  const handlePickUpload = (mode: 'crop' | 'direct') => {
    uploadModeRef.current = mode
    fileInputRef.current?.click()
  }

  const setDirectUploadFile = (file: File | Blob, name: string, message?: string) => {
    clearPendingUpload()
    const nextPreviewUrl = URL.createObjectURL(file)
    pendingPreviewUrlRef.current = nextPreviewUrl
    setPendingUpload({
      blob: file,
      name,
      previewUrl: nextPreviewUrl,
    })
    setDraft((currentDraft) => ({
      ...currentDraft,
      iconSource: 'upload',
    }))
    setNotice(message || '')
    setError('')
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (uploadModeRef.current === 'direct' || file.type === 'image/gif') {
      setDirectUploadFile(
        file,
        file.name,
        file.type === 'image/gif' ? 'GIF 已直接使用原图，以保留动图效果。' : '',
      )
      return
    }

    clearCropperSourceUrl()
    const sourceUrl = URL.createObjectURL(file)
    cropperSourceUrlRef.current = sourceUrl
    setCropperSource({
      src: sourceUrl,
      name: file.name,
    })
    setCropperOpen(true)
    setError('')
    setNotice('')
  }

  const handleCropCancel = () => {
    setCropperOpen(false)
    setCropperSource(null)
    clearCropperSourceUrl()
  }

  const handleCropConfirm = ({ blob, bgColor }: IconCropperConfirmPayload) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      background: bgColor,
      iconSource: 'upload',
    }))
    setDirectUploadFile(blob, cropperSource?.name || 'cropped-engine-icon.png')
    handleCropCancel()
  }

  const removeLocalAsset = async (localKey?: string) => {
    if (!localKey) return
    await assetsRepository.removeAsset(localKey)
  }

  const handleDeleteEngine = async (engine: SearchEngineItem) => {
    if (engine.readonly) return
    const success = removeSearchEngine(engine.id)
    if (success && engine.icon.source === 'upload') {
      await removeLocalAsset(engine.icon.localKey)
    }
  }

  const handleResetEngines = async () => {
    const customLocalKeys = profile.searchEngines
      .filter((engine) => !engine.readonly && engine.icon.source === 'upload')
      .map((engine) => engine.icon.localKey)
      .filter((localKey): localKey is string => !!localKey)

    resetSearchEngines()
    await Promise.all(customLocalKeys.map(removeLocalAsset))
  }

  const saveDraft = async () => {
    if (saving) return

    const name = draft.name.trim()
    const url = draft.url.trim()
    if (!name) {
      setError('请输入搜索引擎名称')
      return
    }

    if (!url.includes('%s')) {
      setError('搜索地址必须包含 %s')
      return
    }

    let nextLocalKey: string | undefined
    let icon = previewIcon

    if (draft.iconSource === 'url') {
      const iconUrl = normalizeUrl(draft.onlineIconUrl)
      if (!iconUrl) {
        setError('请输入合法图标 URL')
        return
      }
      icon = createIconConfig({
        draft: {
          ...draft,
          onlineIconUrl: iconUrl,
        },
        baseIcon: editingEngine?.icon,
      })
    }

    if (draft.iconSource === 'upload') {
      if (pendingUpload) {
        setSaving(true)
        const saveAssetResult = await assetsRepository.saveAsset({
          type: 'icon',
          name: pendingUpload.name,
          blob: pendingUpload.blob,
        })
        setSaving(false)

        if (!saveAssetResult.success) {
          setError(saveAssetResult.error)
          return
        }

        nextLocalKey = saveAssetResult.data
      } else if (editingLocalKey) {
        nextLocalKey = editingLocalKey
      } else {
        setError('请先上传图标')
        return
      }

      icon = createIconConfig({
        draft,
        localKey: nextLocalKey,
        baseIcon: editingEngine?.icon,
      })
    }

    const now = Date.now()
    const oldLocalKey = editingLocalKey
    const success = editingEngine
      ? updateSearchEngine(editingEngine.id, {
          name,
          url,
          icon,
        })
      : addSearchEngine({
          id: createSearchEngineId(),
          name,
          url,
          icon,
          enabled: true,
          readonly: false,
          createdAt: now,
          updatedAt: now,
        })

    if (!success) {
      if (nextLocalKey && nextLocalKey !== oldLocalKey) {
        await removeLocalAsset(nextLocalKey)
      }
      setError(editingEngine ? '保存失败' : '添加失败')
      return
    }

    if (oldLocalKey && oldLocalKey !== nextLocalKey) {
      await removeLocalAsset(oldLocalKey)
    }

    setPage('list')
    setEditingEngineId(null)
    clearPendingUpload()
    clearCropperSourceUrl()
    setError('')
    setNotice('')
  }

  return (
    <>
      <AppModal
        childrenClassName="h-full p-0"
        className="h-[min(640px,calc(100vh-64px))] w-[min(94vw,980px)] max-w-none rounded-none px-0 py-0 sm:rounded-2xl"
        footer={false}
        onClose={onClose}
        open={open}
        title={false}
      >
        <div className="flex h-full min-h-0 bg-popover text-popover-foreground">
          <aside className="flex h-full w-40 shrink-0 flex-col border-r border-border">
            <div className="px-4 pb-2 pt-4 text-lg font-semibold text-foreground">
              搜索引擎
            </div>
            <nav className="flex flex-col gap-1 px-2">
              {NAV_ITEMS.map((item) => (
                <button
                  className={cn(
                    'w-full rounded-md px-3 py-2 text-left text-sm text-foreground/80 transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50',
                    page === item.value && 'bg-primary/10 text-primary',
                  )}
                  key={item.value}
                  onClick={() => {
                    if (item.value === 'custom' && page !== 'custom') {
                      openCreatePage()
                      return
                    }
                    setPage(item.value)
                  }}
                  type="button"
                >
                  {item.label}
                </button>
              ))}
            </nav>
            <div className="flex-1" />
            <div className="p-2">
              <button
                className="w-full rounded-md px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                onClick={() => void handleResetEngines()}
                type="button"
              >
                恢复默认
              </button>
            </div>
          </aside>

          <div className="relative min-h-0 flex-1 overflow-hidden">
            <AnimatePresence mode="wait">
              {page === 'list' ? (
                <motion.div
                  animate={{ opacity: 1, x: 0 }}
                  className="flex h-full min-h-0 flex-col"
                  exit={{ opacity: 0, x: -18 }}
                  initial={{ opacity: 0, x: 18 }}
                  key="list"
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="flex items-center justify-between gap-3 px-5 pt-5">
                    <div>
                      <div className="text-lg font-semibold text-foreground">引擎列表</div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        启用、切换默认或管理自定义搜索引擎。
                      </div>
                    </div>
                    <Button
                      onClick={openCreatePage}
                      size="sm"
                      type="button"
                    >
                      新建自定义引擎
                    </Button>
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto p-5 pt-3">
                    {profile.searchEngines.map((engine) => {
                      const isDefault = engine.id === profile.searchBar.engineId
                      const cannotDisable = engine.enabled && enabledCount <= 1

                      return (
                        <div
                          className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-accent/60"
                          key={engine.id}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <SearchEngineIcon
                              className="size-8"
                              engine={engine}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-foreground">
                                {engine.name}
                              </div>
                            </div>
                          </div>

                          <div className="grid shrink-0 grid-cols-[36px_40px_78px_40px] items-center justify-items-center gap-2">
                            {!engine.readonly && !isDefault ? (
                              <Button
                                aria-label="删除"
                                className="text-destructive hover:text-destructive"
                                onClick={() => void handleDeleteEngine(engine)}
                                size="icon"
                                type="button"
                                variant="ghost"
                              >
                                <span className="i-solar-trash-bin-minimalistic-line-duotone text-lg" />
                              </Button>
                            ) : (
                              <span />
                            )}
                            {!engine.readonly ? (
                              <Button
                                aria-label="编辑"
                                className="text-muted-foreground hover:text-foreground"
                                onClick={() => openEditPage(engine)}
                                size="icon"
                                type="button"
                                variant="ghost"
                              >
                                <span className="i-lucide-pencil text-lg" />
                              </Button>
                            ) : (
                              <span
                                className="flex size-7 items-center justify-center rounded-md bg-muted/70 text-muted-foreground"
                                title="内置引擎"
                              >
                                <span className="i-lucide-lock text-sm" />
                              </span>
                            )}
                            {isDefault ? (
                              <span className="rounded-sm border border-pink-500 px-2 py-0.5 text-xs text-pink-500">
                                Active
                              </span>
                            ) : engine.enabled ? (
                              <Button
                                className="h-8 px-2 text-xs"
                                onClick={() => setDefaultSearchEngine(engine.id)}
                                type="button"
                                variant="ghost"
                              >
                                设为默认
                              </Button>
                            ) : (
                              <span />
                            )}
                            <div className="flex size-9 items-center justify-center rounded-lg hover:bg-background/60">
                              <Switch
                                checked={engine.enabled}
                                disabled={cannotDisable}
                                onCheckedChange={(checked) =>
                                  toggleSearchEngine(engine.id, checked)
                                }
                                size="sm"
                              />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  animate={{ opacity: 1, x: 0 }}
                  className="flex h-full min-h-0 flex-col"
                  exit={{ opacity: 0, x: 18 }}
                  initial={{ opacity: 0, x: -18 }}
                  key="custom"
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="flex items-center justify-between gap-3 px-5 pt-5">
                    <div>
                      <div className="text-lg font-semibold text-foreground">
                        {editingEngine ? '编辑引擎' : '自定义引擎'}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        搜索地址必须包含 %s 作为关键词占位符。
                      </div>
                    </div>
                  </div>

                  <div className="flex min-h-0 flex-1 gap-6 overflow-y-auto p-5">
                    <div className="min-w-0 flex-1 space-y-5">
                      <div className="grid gap-4">
                        <div className="grid gap-2">
                          <Label>引擎名称</Label>
                          <Input
                            onChange={(event) =>
                              setDraft((currentDraft) => ({
                                ...currentDraft,
                                name: event.target.value,
                              }))
                            }
                            placeholder="例如: Bing"
                            value={draft.name}
                          />
                        </div>

                        <div className="grid gap-2">
                          <Label>搜索地址</Label>
                          <Input
                            onChange={(event) =>
                              setDraft((currentDraft) => ({
                                ...currentDraft,
                                url: event.target.value,
                              }))
                            }
                            placeholder="https://www.bing.com/search?q=%s"
                            value={draft.url}
                          />
                          <div className="text-xs text-muted-foreground">
                            搜索地址必须包含 `%s` 作为关键词占位符。
                          </div>
                        </div>

                        <div className="grid gap-2">
                          <Label>图标颜色</Label>
                          <ColorSwatchPicker
                            className="mt-0"
                            onChange={(background) =>
                              setDraft((currentDraft) => ({
                                ...currentDraft,
                                background,
                              }))
                            }
                            presetColors={ENGINE_COLOR_PRESETS}
                            value={draft.background}
                            visibleCount={8}
                          />
                        </div>

                      </div>

                      <div className="grid gap-2">
                        <div className="text-sm font-semibold text-foreground">图标设置</div>
                        <Tabs
                          onValueChange={handleSourceChange}
                          value={draft.iconSource}
                        >
                          <TabsList className="grid h-11 w-full max-w-md grid-cols-3 rounded-xl">
                            <TabsTrigger value="text">文字图标</TabsTrigger>
                            <TabsTrigger value="upload">上传</TabsTrigger>
                            <TabsTrigger value="url">在线URL</TabsTrigger>
                          </TabsList>
                          <TabsContent
                            className="mt-3"
                            value="text"
                          >
                            <Input
                              className="h-10 max-w-sm"
                              maxLength={3}
                              onChange={(event) =>
                                setDraft((currentDraft) => ({
                                  ...currentDraft,
                                  textValue: event.target.value,
                                }))
                              }
                              placeholder="默认使用名称前最多 3 个字"
                              value={draft.textValue}
                            />
                          </TabsContent>
                          <TabsContent
                            className="mt-3"
                            value="upload"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                onClick={() => handlePickUpload('crop')}
                                type="button"
                                variant="secondary"
                              >
                                裁剪为静态图标
                              </Button>
                              <Button
                                onClick={() => handlePickUpload('direct')}
                                type="button"
                                variant="outline"
                              >
                                直接使用原图
                              </Button>
                            </div>
                            <div className="mt-2 text-xs text-muted-foreground">
                              GIF 会直接使用原图以保留动图效果。
                            </div>
                            <input
                              accept="image/*"
                              className="hidden"
                              onChange={handleFileChange}
                              ref={fileInputRef}
                              type="file"
                            />
                          </TabsContent>
                          <TabsContent
                            className="mt-3"
                            value="url"
                          >
                            <Input
                              className="h-10 max-w-md"
                              onBlur={() => {
                                const iconUrl = normalizeUrl(draft.onlineIconUrl)
                                if (iconUrl) {
                                  setDraft((currentDraft) => ({
                                    ...currentDraft,
                                    onlineIconUrl: iconUrl,
                                  }))
                                }
                              }}
                              onChange={(event) =>
                                setDraft((currentDraft) => ({
                                  ...currentDraft,
                                  onlineIconUrl: event.target.value,
                                }))
                              }
                              placeholder="https://example.com/icon.png"
                              value={draft.onlineIconUrl}
                            />
                          </TabsContent>
                        </Tabs>
                      </div>

                      {notice ? <div className="text-sm text-muted-foreground">{notice}</div> : null}
                      {error ? <div className="text-sm text-destructive">{error}</div> : null}
                    </div>

                    <aside className="w-55 shrink-0">
                      <div className="mb-2 text-sm font-semibold text-foreground">预览</div>
                      <EnginePreview
                        engine={previewEngine}
                        previewUrl={previewUrl}
                      />
                    </aside>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-2 px-6 pb-5">
                    <Button
                      onClick={() => {
                        setPage('list')
                        setEditingEngineId(null)
                        resetDraft()
                      }}
                      type="button"
                      variant="outline"
                    >
                      返回
                    </Button>
                    <Button
                      disabled={saving}
                      onClick={() => void saveDraft()}
                      type="button"
                    >
                      {saving ? '保存中...' : '保存'}
                    </Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </AppModal>

      <IconCropperModal
        background={draft.background}
        onBackgroundChange={(background) =>
          setDraft((currentDraft) => ({ ...currentDraft, background }))
        }
        onCancel={handleCropCancel}
        onConfirm={handleCropConfirm}
        open={cropperOpen}
        src={cropperSource?.src ?? null}
      />
    </>
  )
}
