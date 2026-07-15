import {
  AnimatePresence,
  motion,
} from 'framer-motion'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react'

import ColorSwatchPicker from '@/components/ColorSwatchPicker'
import { AppModal } from '@/components/common/AppModal'
import { Button } from '@/components/ui/button'
import { DEFAULT_ICON_INNER_RADIUS } from '@/constants/desktop'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { assetsRepository } from '@/data/repositories/assets.repository'
import {
  DEFAULT_SHORTCUT_ICON_BACKGROUND as DEFAULT_ICON_BACKGROUND,
  DEFAULT_SHORTCUT_ICON_COLOR as DEFAULT_ICON_COLOR,
  DEFAULT_SHORTCUT_ICON_PADDING as DEFAULT_ICON_PADDING,
  DEFAULT_SHORTCUT_ICON_RADIUS as DEFAULT_ICON_RADIUS,
  createShortcutAppearance,
  createShortcutIconConfig as createIconConfig,
  createShortcutId,
  inferShortcutNameFromUrl as inferNameFromUrl,
  normalizeShortcutUrl as normalizeUrl,
} from '@/lib/shortcut-core'
import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl'
import {
  downloadIconMarketAsset,
  type IconMarketItem,
  type IconMarketResult,
} from '@/services/icon-market'
import { useBackendServiceStore } from '@/store/modules/backend-service.store'
import { useDesktopProfileStore } from '@/store/modules/desktop-profile.store'
import type {
  DesktopIconConfig,
  DesktopPosition,
  ShortcutItem,
} from '@/types/desktop'
import { cn } from '@/utils'

import {
  IconCropperModal,
  type IconCropperConfirmPayload,
} from '../IconCropperModal'
import { DesktopIconGlyph, isImageIconConfig } from '../DesktopIconGlyph'
import { IconMarketPanel } from './IconMarketPanel'

type ShortcutIconSourceTab = 'text' | 'upload' | 'url'
type ShortcutEditorPage = 'market' | 'custom'

export type ShortcutEditorTarget =
  | {
    /** 创建模式。 */
    mode: 'create'
    /** 添加到哪个桌面面板。 */
    panelId: string
  }
  | {
    /** 编辑模式。 */
    mode: 'edit'
    /** 所属桌面面板。 */
    panelId: string
    /** 快捷方式 ID。 */
    shortcutId: string
  }
  | {
    /** 文件夹内快捷方式编辑模式。 */
    mode: 'edit-folder'
    /** 所属桌面面板。 */
    panelId: string
    /** 所属文件夹 ID。 */
    folderId: string
    /** 快捷方式 ID。 */
    shortcutId: string
  }

type ShortcutEditorDraft = {
  /** 地址。 */
  href: string
  /** 名称。 */
  title: string
  /** 图标背景色。 */
  background: string
  /** 图标来源。 */
  iconSource: ShortcutIconSourceTab
  /** 文字图标内容。 */
  textValue: string
  /** 在线图标 URL。 */
  onlineIconUrl: string
  /** 图标内部边距。 */
  padding: number
  /** 图标内容裁切圆角。 */
  innerRadius: number
  /** 是否显示图标阴影。 */
  shadow: boolean
  /** 是否跟随桌面全局圆角。 */
  followGlobalRadius: boolean
  /** 单项外圆角比例。 */
  radiusRatio: number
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

type ShortcutEditorModalProps = {
  /** 是否打开。 */
  open: boolean
  /** 编辑目标。 */
  target: ShortcutEditorTarget | null
  /** 编辑模式下的快捷方式。 */
  shortcut: ShortcutItem | null
  /** 编辑模式下的桌面位置，仅顶层快捷方式用于显示尺寸。 */
  shortcutPosition?: DesktopPosition | null
  /** 关闭弹窗。 */
  onClose: () => void
  /** 创建快捷方式。 */
  onCreate: (panelId: string, shortcut: ShortcutItem) => boolean
  /** 更新快捷方式。 */
  onUpdate: (
    panelId: string,
    shortcutId: string,
    patch: Partial<Pick<ShortcutItem, 'title' | 'href' | 'icon' | 'appearance' | 'description'>>,
  ) => boolean
  /** 更新文件夹内快捷方式。 */
  onUpdateFolderShortcut: (
    panelId: string,
    folderId: string,
    shortcutId: string,
    patch: Partial<Pick<ShortcutItem, 'title' | 'href' | 'icon' | 'appearance' | 'description'>>,
  ) => boolean
}

const ICON_COLOR_PRESETS = [
  '#ffffff',
  '#000000',
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  'transparent',
] as const

const createDefaultDraft = (globalRadiusRatio: number): ShortcutEditorDraft => ({
  href: '',
  title: '',
  background: DEFAULT_ICON_BACKGROUND,
  iconSource: 'text',
  textValue: '',
  onlineIconUrl: '',
  padding: DEFAULT_ICON_PADDING,
  innerRadius: DEFAULT_ICON_INNER_RADIUS,
  shadow: true,
  followGlobalRadius: true,
  radiusRatio: globalRadiusRatio,
})

const getInitialPage = (target: ShortcutEditorTarget | null): ShortcutEditorPage =>
  target?.mode === 'create' ? 'market' : 'custom'

const getDraftFromShortcut = (
  shortcut: ShortcutItem,
  globalRadiusRatio: number,
): ShortcutEditorDraft => {
  const icon = shortcut.icon
  const iconSource: ShortcutIconSourceTab =
    icon.source === 'upload' ? 'upload' : icon.source === 'url' || icon.source === 'favicon' ? 'url' : 'text'

  return {
    href: shortcut.href,
    title: shortcut.title,
    background: icon.background || DEFAULT_ICON_BACKGROUND,
    iconSource,
    textValue: icon.source === 'text' ? icon.value : '',
    onlineIconUrl: iconSource === 'url' ? icon.value : '',
    padding: icon.padding ?? DEFAULT_ICON_PADDING,
    innerRadius: icon.innerRadius ?? DEFAULT_ICON_INNER_RADIUS,
    shadow: icon.shadow ?? true,
    followGlobalRadius: shortcut.appearance?.radiusRatio === undefined,
    radiusRatio: shortcut.appearance?.radiusRatio ?? globalRadiusRatio,
  }
}

type IconPreviewFrameProps = {
  /** 预览标题。 */
  title: string
  /** 预览图标。 */
  icon: DesktopIconConfig
  /** 临时图片地址。 */
  previewUrl?: string
  /** 额外类名。 */
  className?: string
  /** 图标实际外圆角比例。 */
  radiusRatio: number
}

const IconPreviewFrame = ({
  title,
  icon,
  previewUrl,
  className,
  radiusRatio,
}: IconPreviewFrameProps) => {
  const isImageIcon = isImageIconConfig(icon)
  const hasShadow = icon.shadow ?? true
  const radius = `${Math.round(Math.min(0.5, Math.max(0, radiusRatio)) * 100)}%`

  return (
    <div className={cn('aspect-square w-28 rounded-2xl border border-border bg-background p-2', hasShadow && 'shadow-lg shadow-black/10', className)}>
      <div
        className="alpha-bg size-full overflow-hidden border border-border/80"
        style={{ borderRadius: radius }}
      >
        <div
          className="flex size-full items-center justify-center overflow-hidden"
          style={{
            background: icon.background,
            borderRadius: radius,
            color: icon.color,
            padding: icon.padding,
          }}
        >
          <span
            className="flex size-full items-center justify-center overflow-hidden"
            style={{ borderRadius: icon.innerRadius ?? DEFAULT_ICON_INNER_RADIUS }}
          >
            {previewUrl ? (
              <img
                alt={title}
                className="size-full object-contain"
                draggable={false}
                src={previewUrl}
              />
            ) : (
              <DesktopIconGlyph
                className={isImageIcon ? 'size-full' : 'size-[72%]'}
                icon={icon}
                title={title}
              />
            )}
          </span>
        </div>
      </div>
    </div>
  )
}

/** 添加/编辑桌面顶层导航图标。 */
export const ShortcutEditorModal = ({
  open,
  target,
  shortcut,
  shortcutPosition,
  onClose,
  onCreate,
  onUpdate,
  onUpdateFolderShortcut,
}: ShortcutEditorModalProps) => {
  const backendOrigin = useBackendServiceStore((state) => state.origin)
  const globalRadiusRatio = useDesktopProfileStore(
    (state) => state.profile.iconStyle.radiusRatio,
  )
  const [draft, setDraft] = useState<ShortcutEditorDraft>(() =>
    createDefaultDraft(globalRadiusRatio),
  )
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null)
  const [cropperOpen, setCropperOpen] = useState(false)
  const [cropperSource, setCropperSource] = useState<CropperSource | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [activePage, setActivePage] = useState<ShortcutEditorPage>(() =>
    getInitialPage(target),
  )

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const uploadModeRef = useRef<'crop' | 'direct'>('crop')
  const pendingPreviewUrlRef = useRef<string | null>(null)
  const cropperSourceUrlRef = useRef<string | null>(null)

  const editingLocalKey =
    shortcut?.icon.source === 'upload' ? shortcut.icon.localKey : undefined
  const existingUploadUrl = useAssetObjectUrl(
    draft.iconSource === 'upload' && !pendingUpload ? editingLocalKey : undefined,
  )

  const isEditing = target?.mode === 'edit' || target?.mode === 'edit-folder'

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
    setError('')
    setNotice('')
    setCropperOpen(false)
    setCropperSource(null)
    setDraft(
      shortcut && isEditing
        ? getDraftFromShortcut(shortcut, globalRadiusRatio)
        : createDefaultDraft(globalRadiusRatio),
    )
  }

  useEffect(() => {
    if (!open) return
    setActivePage(getInitialPage(target))
    resetDraft()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    target?.mode,
    target?.panelId,
    target?.mode === 'edit-folder' ? target.folderId : '',
    target && target.mode !== 'create' ? target.shortcutId : '',
  ])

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
        baseIcon: shortcut?.icon,
      }),
    [draft, editingLocalKey, shortcut?.icon],
  )

  const previewUrl =
    draft.iconSource === 'upload'
      ? pendingUpload?.previewUrl || existingUploadUrl
      : draft.iconSource === 'url'
        ? normalizeUrl(draft.onlineIconUrl)
        : ''

  const handleSourceChange = (value: string) => {
    const nextSource = value as ShortcutIconSourceTab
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
    const previewUrl = URL.createObjectURL(file)
    pendingPreviewUrlRef.current = previewUrl
    setPendingUpload({
      blob: file,
      name,
      previewUrl,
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
    setDirectUploadFile(blob, cropperSource?.name || 'cropped-icon.png')
    handleCropCancel()
  }

  const saveDraft = async (continueEditing: boolean) => {
    if (!target || saving) return

    const href = normalizeUrl(draft.href)
    if (!href) {
      setError('请输入合法地址')
      return
    }

    const title = draft.title.trim() || inferNameFromUrl(href)
    let newLocalKey: string | undefined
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
        baseIcon: shortcut?.icon,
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

        newLocalKey = saveAssetResult.data
      } else if (editingLocalKey) {
        newLocalKey = editingLocalKey
      } else {
        setError('请先上传图标')
        return
      }

      icon = createIconConfig({
        draft,
        localKey: newLocalKey,
        baseIcon: shortcut?.icon,
      })
    }

    const now = Date.now()
    const oldLocalKey = editingLocalKey
    const appearance = createShortcutAppearance(
      shortcut?.appearance,
      draft.followGlobalRadius,
      draft.radiusRatio,
    )
    const shortcutPayload: ShortcutItem = {
      id: isEditing && shortcut ? shortcut.id : createShortcutId(),
      type: 'shortcut',
      title,
      href,
      icon,
      appearance,
      createdAt: shortcut?.createdAt || now,
      updatedAt: now,
    }

    const patch = {
      title,
      href,
      icon,
      appearance,
    }
    const success =
      target.mode === 'create'
        ? onCreate(target.panelId, shortcutPayload)
        : target.mode === 'edit-folder'
          ? onUpdateFolderShortcut(target.panelId, target.folderId, target.shortcutId, patch)
          : onUpdate(target.panelId, target.shortcutId, patch)

    if (!success) {
      if (newLocalKey && newLocalKey !== oldLocalKey) {
        await assetsRepository.removeAsset(newLocalKey)
      }
      setError(target.mode === 'create' ? '添加失败，当前桌面可能没有空位' : '保存失败')
      return
    }

    if (oldLocalKey && oldLocalKey !== newLocalKey) {
      await assetsRepository.removeAsset(oldLocalKey)
    }

    if (continueEditing && target.mode === 'create') {
      clearPendingUpload()
      clearCropperSourceUrl()
      setDraft(createDefaultDraft(globalRadiusRatio))
      setError('')
      setNotice('')
      return
    }

    onClose()
  }

  /** 下载市场图标到本地资源库，再原子提交桌面导航。 */
  const handleApplyMarketItem = async (
    item: IconMarketItem,
  ): Promise<IconMarketResult<boolean>> => {
    if (!target) return { success: false, error: '当前没有可用的添加目标' }
    const href = normalizeUrl(item.url)
    if (!href) return { success: false, error: '该市场导航的目标地址无效' }

    const downloadResult = await downloadIconMarketAsset(backendOrigin, item.icon)
    if (!downloadResult.success) return downloadResult

    const saveAssetResult = await assetsRepository.saveAsset({
      type: 'icon',
      name: item.icon.split('/').pop() || item.name,
      blob: downloadResult.data,
    })
    if (!saveAssetResult.success) return saveAssetResult

    const localKey = saveAssetResult.data
    const now = Date.now()
    const icon: DesktopIconConfig = {
      source: 'upload',
      value: '',
      localKey,
      color: shortcut?.icon.color || DEFAULT_ICON_COLOR,
      background: DEFAULT_ICON_BACKGROUND,
      radius: shortcut?.icon.radius ?? DEFAULT_ICON_RADIUS,
      padding: DEFAULT_ICON_PADDING,
      innerRadius: DEFAULT_ICON_INNER_RADIUS,
      shadow: shortcut?.icon.shadow ?? true,
    }
    const shortcutPayload: ShortcutItem = {
      id: isEditing && shortcut ? shortcut.id : createShortcutId(),
      type: 'shortcut',
      title: item.name.trim() || inferNameFromUrl(href),
      href,
      description: item.description || undefined,
      icon,
      createdAt: shortcut?.createdAt || now,
      updatedAt: now,
    }
    const patch = {
      title: shortcutPayload.title,
      href: shortcutPayload.href,
      description: shortcutPayload.description,
      icon,
    }
    const applied =
      target.mode === 'create'
        ? onCreate(target.panelId, shortcutPayload)
        : target.mode === 'edit-folder'
          ? onUpdateFolderShortcut(target.panelId, target.folderId, target.shortcutId, patch)
          : onUpdate(target.panelId, target.shortcutId, patch)

    if (!applied) {
      await assetsRepository.removeAsset(localKey)
      return {
        success: false,
        error: target.mode === 'create' ? '添加失败，当前桌面可能没有空位' : '替换导航失败',
      }
    }

    if (editingLocalKey && editingLocalKey !== localKey) {
      await assetsRepository.removeAsset(editingLocalKey)
    }
    return { success: true, data: true }
  }

  const textLabel = draft.title || '图标'
  const effectiveRadiusRatio = draft.followGlobalRadius
    ? globalRadiusRatio
    : draft.radiusRatio
  const modalTitle = isEditing ? '编辑导航' : '添加导航'
  const pageTitle = activePage === 'market' ? '图标市场' : '自定义导航'
  const isCustomPage = activePage === 'custom'
  const previewSizeLabel = shortcutPosition
    ? `${shortcutPosition.spanX}×${shortcutPosition.spanY}`
    : '1×1'

  return (
    <>
      <AppModal
        childrenClassName="h-[min(720px,calc(100vh-64px))] max-h-[calc(100vh-64px)] overflow-hidden p-0"
        className="w-[min(94vw,980px)] rounded-none sm:rounded-2xl"
        footer={false}
        maskClassName="z-[90]"
        onClose={onClose}
        open={open}
        title={false}
      >
        <div className="flex h-full min-h-0 flex-col bg-popover text-popover-foreground">
          <header className="flex min-h-16 shrink-0 items-center justify-between gap-4 border-b border-border px-6 pr-14">
            <div className="min-w-0">
              <div className="text-lg font-semibold leading-6">{modalTitle}</div>
              <div className="text-xs text-muted-foreground">{pageTitle}</div>
            </div>
            <Button
              onClick={() =>
                setActivePage((currentPage) =>
                  currentPage === 'market' ? 'custom' : 'market',
                )
              }
              type="button"
              variant="outline"
            >
              {activePage === 'market'
                ? target?.mode === 'edit'
                  ? '返回自定义'
                  : '自定义添加'
                : '图标市场'}
            </Button>
          </header>

          <div className="relative min-h-0 flex-1 overflow-hidden">
            <AnimatePresence mode="wait">
              {activePage === 'market' ? (
                <motion.div
                  animate={{ opacity: 1, x: 0 }}
                  className="h-full min-h-0"
                  exit={{ opacity: 0, x: -18 }}
                  initial={{ opacity: 0, x: 18 }}
                  key="market"
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  <IconMarketPanel
                    mode={target?.mode === 'create' ? 'create' : 'edit'}
                    onApply={handleApplyMarketItem}
                    onApplied={onClose}
                    onBack={() => setActivePage('custom')}
                  />
                </motion.div>
              ) : (
                <motion.div
                  animate={{ opacity: 1, x: 0 }}
                  className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_160px] gap-6 overflow-y-auto px-6 py-4 max-md:grid-cols-1"
                  exit={{ opacity: 0, x: 18 }}
                  initial={{ opacity: 0, x: -18 }}
                  key="custom"
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="grid min-w-0 content-start grid-cols-2 gap-x-5 gap-y-4 max-sm:grid-cols-1">
                    <div className="grid gap-2">
                      <Label>地址</Label>
                      <Input
                        className="h-11 rounded-xl text-base"
                        onBlur={() => {
                          const href = normalizeUrl(draft.href)
                          if (href) {
                            setDraft((currentDraft) => ({ ...currentDraft, href }))
                          }
                        }}
                        onChange={(event) =>
                          setDraft((currentDraft) => ({
                            ...currentDraft,
                            href: event.target.value,
                          }))
                        }
                        placeholder="https://example.com"
                        value={draft.href}
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label>名称</Label>
                      <Input
                        className="h-11 rounded-xl text-base"
                        onChange={(event) =>
                          setDraft((currentDraft) => ({
                            ...currentDraft,
                            title: event.target.value,
                          }))
                        }
                        placeholder="名称"
                        value={draft.title}
                      />
                    </div>

                    {target?.mode === 'edit' && shortcutPosition ? (
                      <div className="col-span-2 flex h-9 items-center justify-between rounded-xl bg-muted/55 px-3 text-sm text-muted-foreground max-sm:col-span-1">
                        <span>当前尺寸</span>
                        <span className="font-medium text-foreground">
                          {shortcutPosition.spanX}x{shortcutPosition.spanY}
                        </span>
                      </div>
                    ) : null}

                    <div className="grid content-start gap-3 rounded-xl border border-border bg-muted/20 p-4">
                      <Label>图标颜色</Label>
                      <ColorSwatchPicker
                        className="mt-0"
                        onChange={(color) =>
                          setDraft((currentDraft) => ({
                            ...currentDraft,
                            background: color,
                          }))
                        }
                        presetColors={ICON_COLOR_PRESETS}
                        value={draft.background}
                      />
                    </div>

                    <div className="grid content-start gap-3 rounded-xl border border-border bg-muted/20 p-4">
                      <div className="flex items-center justify-between gap-4">
                        <Label>外观设置</Label>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground">
                          <span>阴影</span>
                          <Switch
                            checked={draft.shadow}
                            onCheckedChange={(checked) =>
                              setDraft((currentDraft) => ({
                                ...currentDraft,
                                shadow: checked,
                              }))
                            }
                            size="sm"
                          />
                        </label>
                      </div>
                      <div className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
                        <span>外圆角</span>
                        <label className="flex items-center gap-2">
                          <span>跟随全局</span>
                          <Switch
                            checked={draft.followGlobalRadius}
                            onCheckedChange={(checked) =>
                              setDraft((currentDraft) => ({
                                ...currentDraft,
                                followGlobalRadius: checked,
                                radiusRatio: checked
                                  ? globalRadiusRatio
                                  : currentDraft.radiusRatio,
                              }))
                            }
                            size="sm"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-[1fr_44px] items-center gap-3">
                        <Slider
                          disabled={draft.followGlobalRadius}
                          max={50}
                          min={0}
                          onValueChange={([radius = 0]) =>
                            setDraft((currentDraft) => ({
                              ...currentDraft,
                              radiusRatio: radius / 100,
                            }))
                          }
                          step={1}
                          value={[Math.round(effectiveRadiusRatio * 100)]}
                        />
                        <div className="text-right text-sm tabular-nums text-muted-foreground">
                          {Math.round(effectiveRadiusRatio * 100)}%
                        </div>
                      </div>
                      <div className="grid grid-cols-[1fr_44px] items-center gap-3">
                        <div className="text-sm text-muted-foreground">边距</div>
                        <div className="text-right text-sm tabular-nums text-muted-foreground">
                          {draft.padding}px
                        </div>
                        <Slider
                          className="col-span-2"
                          max={24}
                          min={0}
                          onValueChange={([padding = 0]) =>
                            setDraft((currentDraft) => ({
                              ...currentDraft,
                              padding,
                            }))
                          }
                          step={1}
                          value={[draft.padding]}
                        />
                      </div>
                      <div className="grid grid-cols-[1fr_44px] items-center gap-3">
                        <div className="text-sm text-muted-foreground">内圆角</div>
                        <div className="text-right text-sm tabular-nums text-muted-foreground">
                          {draft.innerRadius}px
                        </div>
                        <Slider
                          className="col-span-2"
                          max={24}
                          min={0}
                          onValueChange={([innerRadius = 0]) =>
                            setDraft((currentDraft) => ({
                              ...currentDraft,
                              innerRadius,
                            }))
                          }
                          step={1}
                          value={[draft.innerRadius]}
                        />
                      </div>
                    </div>

                    <div className="col-span-2 grid gap-2 rounded-xl border border-border bg-muted/20 p-4 max-sm:col-span-1">
                      <Label>图标选择</Label>
                      <div className="w-full">
                        <Tabs
                          onValueChange={handleSourceChange}
                          value={draft.iconSource}
                        >
                          <TabsList className="grid h-11 w-full grid-cols-3 rounded-xl">
                            <TabsTrigger value="text">文字图标</TabsTrigger>
                            <TabsTrigger value="upload">上传</TabsTrigger>
                            <TabsTrigger value="url">在线URL</TabsTrigger>
                          </TabsList>

                          <TabsContent
                            className="mt-2"
                            value="text"
                          >
                            <div className="">
                              <div className="grid max-w-sm gap-2">
                                <Label className="text-sm text-muted-foreground">文字内容</Label>
                                <Input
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
                              </div>
                            </div>
                          </TabsContent>

                          <TabsContent
                            className="mt-4"
                            value="upload"
                          >
                            <div className="">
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
                              <div className="mt-3 text-sm text-muted-foreground">
                                GIF 会直接使用原图以保留动图；普通图片可裁剪为静态 PNG。
                              </div>
                              <input
                                accept="image/*"
                                className="hidden"
                                onChange={handleFileChange}
                                ref={fileInputRef}
                                type="file"
                              />
                            </div>
                          </TabsContent>

                          <TabsContent
                            className="mt-4 space-y-4"
                            value="url"
                          >
                            <div className="">
                              <Input
                                className="h-11 rounded-xl text-base"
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
                              <div className="text-sm text-muted-foreground mt-1">
                                直接使用网络图标链接，不做本地裁剪。
                              </div>
                            </div>
                          </TabsContent>
                        </Tabs>
                      </div>
                    </div>

                    {notice ? <div className="col-span-2 text-sm text-muted-foreground max-sm:col-span-1">{notice}</div> : null}
                    {error ? <div className="col-span-2 text-sm text-destructive max-sm:col-span-1">{error}</div> : null}
                  </div>

                  <aside className="min-w-0">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold">预览</div>
                      <span
                        className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground"
                        title="桌面尺寸"
                      >
                        {previewSizeLabel}
                      </span>
                    </div>
                    <IconPreviewFrame
                      className="w-36"
                      icon={previewIcon}
                      previewUrl={previewUrl}
                      radiusRatio={effectiveRadiusRatio}
                      title={textLabel}
                    />
                  </aside>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {isCustomPage ? (
            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-6 py-4">
              <Button
                onClick={resetDraft}
                type="button"
                variant="outline"
              >
                重置
              </Button>
              {target?.mode === 'create' ? (
                <Button
                  disabled={saving}
                  onClick={() => void saveDraft(true)}
                  type="button"
                  variant="secondary"
                >
                  保存并继续
                </Button>
              ) : null}
              <Button
                disabled={saving}
                onClick={() => void saveDraft(false)}
                type="button"
              >
                {saving ? '保存中...' : '保存'}
              </Button>
            </div>
          ) : null}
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
