import { AnimatePresence, Reorder, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'

import { AppModal } from '@/components/common/AppModal'
import ColorPicker from '@/components/ColorPicker'
import DSlider from '@/components/DSlider'
import DSwitch from '@/components/DSwitch'
import Target from '@/components/Target'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  DEFAULT_WALLPAPER_CONFIG,
  DEFAULT_WALLPAPER_UPLOAD_LIMITS,
} from '@/constants/desktop'
import { assetsRepository } from '@/data/repositories/assets.repository'
import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl'
import { resolveWallpaperTuning } from '@/lib/desktop-core'
import { useDesktopProfileStore } from '@/store/modules/desktop-profile.store'
import type {
  DesktopImageWallpaper,
  DesktopImageWallpaperTuning,
  DesktopProfile,
  DesktopVideoWallpaperTuning,
  DesktopWallpaperConfig,
  DesktopWallpaperFit,
  DesktopWallpaperItem,
  DesktopWallpaperKind,
  DesktopWallpaperPosition,
  DesktopWallpaperRepeat,
  DesktopWebWallpaperTuning,
} from '@/types/desktop'
import { cn } from '@/utils'

type WallpaperManagerModalProps = {
  /** 是否打开壁纸管理面板。 */
  open: boolean
  /** 关闭壁纸管理面板。 */
  onClose: () => void
  /** 当前桌面档案。 */
  profile: DesktopProfile
}

type WallpaperPanelRoute = 'playlist' | 'custom' | 'market_online'
type AddSource = 'upload' | 'url'
type WallpaperTuningValue = Partial<
  DesktopImageWallpaperTuning & DesktopVideoWallpaperTuning & DesktopWebWallpaperTuning
>

type WallpaperDraft = {
  /** 编辑中的壁纸 ID。 */
  id: string
  /** 壁纸名称。 */
  name: string
  /** 壁纸类型。 */
  kind: DesktopWallpaperKind
  /** 图片来源。 */
  source: AddSource
  /** 在线图片地址。 */
  url: string
  /** 本地上传文件。 */
  file: File | null
  /** 已存在的本地资源 key。 */
  localKey?: string
  /** 单壁纸配置。 */
  tuning?: DesktopImageWallpaperTuning | DesktopVideoWallpaperTuning | DesktopWebWallpaperTuning
}

const NAV_ITEMS: Array<{ value: WallpaperPanelRoute; label: string }> = [
  { value: 'playlist', label: '收藏列表' },
  { value: 'custom', label: '自定义壁纸' },
  { value: 'market_online', label: '在线壁纸' },
]

const FIT_OPTIONS: Array<{ label: string; value: DesktopWallpaperFit }> = [
  { label: '填充', value: 'cover' },
  { label: '适应', value: 'contain' },
  { label: '拉伸', value: 'fill' },
]

const POSITION_OPTIONS: Array<{ label: string; value: DesktopWallpaperPosition }> = [
  { label: '居中', value: 'center' },
  { label: '顶部', value: 'top' },
  { label: '底部', value: 'bottom' },
  { label: '左侧', value: 'left' },
  { label: '右侧', value: 'right' },
]

const REPEAT_OPTIONS: Array<{ label: string; value: DesktopWallpaperRepeat }> = [
  { label: '不重复', value: 'no-repeat' },
  { label: '重复', value: 'repeat' },
  { label: '横向', value: 'repeat-x' },
  { label: '纵向', value: 'repeat-y' },
]

const routeMotion = {
  initial: { opacity: 0, x: 10 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -10 },
}

const createWallpaperId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `wallpaper-${crypto.randomUUID()}`
  }

  return `wallpaper-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

const toNumber = (value: string | number) => Number.parseFloat(String(value)) || 0

const getImageSize = (fit: DesktopWallpaperFit) => (fit === 'fill' ? '100% 100%' : fit)

const inferNameFromFile = (fileName: string) =>
  fileName.replace(/\.[^/.]+$/, '').slice(0, 32) || '自定义壁纸'

const isImageFile = (file: File) =>
  file.type.startsWith('image/') ||
  /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(file.name)

const isVideoFile = (file: File) => {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  return (
    DEFAULT_WALLPAPER_UPLOAD_LIMITS.videoMimeTypes.includes(
      file.type as (typeof DEFAULT_WALLPAPER_UPLOAD_LIMITS.videoMimeTypes)[number],
    ) ||
    DEFAULT_WALLPAPER_UPLOAD_LIMITS.videoExtensions.includes(
      extension as (typeof DEFAULT_WALLPAPER_UPLOAD_LIMITS.videoExtensions)[number],
    )
  )
}

const formatFileSize = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`
  return `${Math.round(bytes / 1024 / 1024)}MB`
}

const isOversizedVideoFile = (file: File) =>
  file.size > DEFAULT_WALLPAPER_UPLOAD_LIMITS.videoMaxBytes

const getUploadAccept = (kind: DesktopWallpaperKind) => {
  if (kind === 'video') return 'video/mp4,video/webm,.mp4,.webm'
  return 'image/*'
}

const getUploadText = (draft: WallpaperDraft) => {
  if (draft.kind === 'video') {
    return draft.file || draft.localKey ? '点击更换视频' : '点击上传视频'
  }

  return draft.file || draft.localKey ? '点击更换' : '点击上传'
}

const resolveAnyWallpaperTuning = (
  defaults: DesktopWallpaperConfig['defaults'],
  item: DesktopWallpaperItem,
) => {
  if (item.kind === 'image') return resolveWallpaperTuning(defaults, item)
  if (item.kind === 'video') return resolveWallpaperTuning(defaults, item)
  return resolveWallpaperTuning(defaults, item)
}

const inferNameFromUrl = (url: string) => {
  try {
    const parsedUrl = new URL(url)
    const lastPart = parsedUrl.pathname.split('/').filter(Boolean).pop()
    return decodeURIComponent(lastPart || parsedUrl.hostname).replace(/\.[^/.]+$/, '').slice(0, 32)
  } catch {
    return url.split('/').filter(Boolean).pop()?.replace(/\.[^/.]+$/, '').slice(0, 32) || '自定义壁纸'
  }
}

const normalizeUrl = (url: string) => {
  const trimmed = url.trim()
  if (!trimmed) return ''

  try {
    return new URL(trimmed).toString()
  } catch {
    try {
      return new URL(`https://${trimmed}`).toString()
    } catch (error) {
      console.error('壁纸地址格式化失败', error)
      return ''
    }
  }
}

const createDraft = (): WallpaperDraft => ({
  id: createWallpaperId(),
  name: '',
  kind: 'image',
  source: 'upload',
  url: '',
  file: null,
})

const createDraftFromItem = (item: DesktopWallpaperItem): WallpaperDraft => ({
  id: item.id,
  name: item.name,
  kind: item.kind,
  source: item.source === 'upload' ? 'upload' : 'url',
  url: item.source === 'url' || item.source === 'builtin' ? item.url ?? '' : '',
  file: null,
  localKey: item.source === 'upload' ? item.localKey : undefined,
  tuning: item.tuning,
})

const getKindLabel = (kind: DesktopWallpaperKind) => {
  if (kind === 'image') return '图片'
  if (kind === 'video') return '视频'
  return '网页'
}

const getKindIcon = (kind: DesktopWallpaperKind) => {
  if (kind === 'image') return 'i-lucide-image'
  if (kind === 'video') return 'i-lucide-film'
  return 'i-lucide-globe'
}

const ConfigSidebarNav = ({
  value,
  onChange,
}: {
  /** 当前路由。 */
  value: WallpaperPanelRoute
  /** 切换路由。 */
  onChange: (value: WallpaperPanelRoute) => void
}) => {
  const itemClassName =
    'w-full rounded-md px-3 py-2 text-left text-sm text-foreground/80 transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="flex h-full w-[150px] shrink-0 flex-col border-r">
      <div className="px-4 pb-2 pt-4 text-lg font-semibold text-foreground">壁纸库</div>
      <div className="flex flex-col gap-1 px-2">
        {NAV_ITEMS.map((item) => (
          <button
            className={cn(itemClassName, value === item.value && 'bg-primary/10 text-primary')}
            key={item.value}
            onClick={() => onChange(item.value)}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const WallpaperPreview = ({
  item,
  wallpaper,
  className,
}: {
  /** 壁纸条目。 */
  item: DesktopWallpaperItem | null
  /** 壁纸配置。 */
  wallpaper: DesktopWallpaperConfig
  /** 额外类名。 */
  className?: string
}) => {
  const localUrl = useAssetObjectUrl(item?.source === 'upload' ? item.localKey : undefined)
  const [videoPlaying, setVideoPlaying] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    setVideoPlaying(false)
  }, [item?.id, item?.kind])

  useEffect(() => {
    if (!item || item.kind !== 'video') return
    const video = videoRef.current
    if (!video) return

    const tuning = resolveWallpaperTuning(wallpaper.defaults, item)
    video.volume = Math.max(0, Math.min(1, tuning.volume))
    video.playbackRate = Math.max(0.25, tuning.playbackRate)
  }, [item, wallpaper.defaults, videoPlaying])

  if (!item) {
    return <div className={cn('rounded-3xl bg-muted', className)} />
  }

  if (item.kind === 'video') {
    const tuning = resolveWallpaperTuning(wallpaper.defaults, item)
    const mediaUrl = item.source === 'upload' ? localUrl : item.url
    const canPlay = !!mediaUrl

    return (
      <div className={cn('relative overflow-hidden rounded-3xl bg-black', className)}>
        {videoPlaying && canPlay ? (
          <video
            autoPlay
            className="size-full"
            controls
            loop={tuning.loop}
            muted={tuning.muted}
            playsInline
            preload="auto"
            ref={videoRef}
            src={mediaUrl}
            style={{
              filter: `blur(${Math.max(0, tuning.blur)}px)`,
              objectFit: tuning.fit === 'fill' ? 'fill' : tuning.fit,
              transform: `scale(${Math.max(0.5, tuning.zoom)})`,
              transformOrigin: 'center',
            }}
          />
        ) : (
          <div className="grid size-full place-items-center text-white/70">
            <div className="grid justify-items-center gap-2">
              <span className="i-lucide-film text-3xl" />
              <span className="text-xs">{canPlay ? '点击播放预览' : '视频待配置'}</span>
            </div>
          </div>
        )}
        <button
          className="absolute bottom-2 right-2 grid size-7 place-items-center rounded-md bg-background/88 text-foreground shadow"
          disabled={!canPlay}
          onClick={(event) => {
            event.stopPropagation()
            setVideoPlaying((current) => !current)
          }}
          type="button"
        >
          <span className={cn(videoPlaying ? 'i-lucide-square' : 'i-lucide-play', 'text-base')} />
        </button>
      </div>
    )
  }

  if (item.kind === 'web') {
    const tuning = resolveWallpaperTuning(wallpaper.defaults, item)

    if (!item.url) {
      return (
        <div className={cn('grid place-items-center overflow-hidden rounded-3xl bg-black text-white/70', className)}>
          <div className="grid justify-items-center gap-2">
            <span className="i-lucide-globe text-3xl" />
            <span className="text-xs">请输入网页地址</span>
          </div>
        </div>
      )
    }

    return (
      <div className={cn('overflow-hidden rounded-3xl bg-black', className)}>
        <iframe
          allow={tuning.allowAudio ? 'autoplay' : undefined}
          className="size-full"
          sandbox={tuning.sandbox === 'relaxed' ? undefined : 'allow-scripts allow-same-origin'}
          src={item.url}
          style={{
            pointerEvents: tuning.allowInteraction ? 'auto' : 'none',
            transform: `scale(${Math.max(0.5, tuning.zoom)})`,
            transformOrigin: 'center',
          }}
          title={item.name || '网页壁纸预览'}
        />
      </div>
    )
  }

  const tuning = resolveWallpaperTuning(wallpaper.defaults, item)
  const mediaUrl = item.source === 'upload' ? localUrl : item.url

  return (
    <div
      className={cn('overflow-hidden rounded-3xl bg-black', className)}
      style={{
        backgroundColor: tuning.background,
        backgroundImage: mediaUrl ? `url(${mediaUrl})` : undefined,
        backgroundPosition: tuning.position,
        backgroundRepeat: tuning.repeat,
        backgroundSize: getImageSize(tuning.fit),
        filter: `blur(${Math.max(0, tuning.blur)}px)`,
      }}
    />
  )
}

const WallpaperCard = ({
  item,
  wallpaper,
  active,
  selectionMode,
  checked,
  onToggleChecked,
  onApply,
  onEdit,
  onDelete,
}: {
  /** 壁纸条目。 */
  item: DesktopWallpaperItem
  /** 壁纸配置。 */
  wallpaper: DesktopWallpaperConfig
  /** 是否当前使用。 */
  active: boolean
  /** 是否选择模式。 */
  selectionMode: boolean
  /** 是否已加入播放列表。 */
  checked: boolean
  /** 切换播放列表。 */
  onToggleChecked: () => void
  /** 应用壁纸。 */
  onApply: () => void
  /** 编辑壁纸。 */
  onEdit: () => void
  /** 删除壁纸。 */
  onDelete: () => void
}) => (
  <motion.div
    className={cn(
      'group relative aspect-video cursor-pointer rounded-xl bg-background transition-all duration-300 ease-linear hover:-translate-y-2 hover:shadow-lg',
    )}
    initial="default"
    onClick={selectionMode ? onToggleChecked : onApply}
    whileHover="hover"
  >
    <button
      aria-label={checked ? '移出播放列表' : '加入播放列表'}
      className={cn(
        'absolute -left-2 -top-2 z-20 grid size-6 place-items-center rounded-full bg-background text-xs shadow-[0_0_16px_rgba(0,0,0,.3)] transition-colors',
        checked ? 'bg-primary text-background' : 'text-foreground',
      )}
      onClick={(event) => {
        event.stopPropagation()
        onToggleChecked()
      }}
      type="button"
    >
      <span className="i-lucide-check text-xl" />
    </button>

    {active ? (
      <span className="absolute right-0 top-0 z-100 rounded-tr-xl rounded-bl-xl bg-purple-600 py-0.5 px-2 text-xs text-white">
        Active
      </span>
    ) : null}

    <div className="relative z-10 flex h-full flex-col overflow-hidden rounded-xl bg-background">
      <div className="min-h-0 flex-1">
        <WallpaperPreview
          className="size-full rounded-none border-0"
          item={item}
          wallpaper={wallpaper}
        />
      </div>
      <motion.div
        className="overflow-hidden"
        variants={{
          default: { height: 0 },
          hover: { height: 'auto' },
        }}
      >
        <div
          className="flex flex-nowrap items-center gap-1 bg-background px-2 py-1.5"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <i className={cn(getKindIcon(item.kind), 'text-foreground/60')} />
            <div className="truncate text-[11px] leading-none text-foreground/80" title={item.name}>
              {item.name || '未命名'}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 text-foreground/60">
            <i
              className="i-lucide-file-pen-line cursor-pointer hover:text-primary"
              onClick={onEdit}
              title="编辑"
            />
            <i
              className={cn('cursor-pointer scale-110', {
                'i-solar-star-bold text-amber-400': checked,
                'i-solar-star-line-duotone text-zinc-500': !checked,
              })}
              onClick={onToggleChecked}
              title={checked ? '移出播放列表' : '加入播放列表'}
            />
            <i
              className={cn(
                'cursor-pointer text-red-500 hover:text-red-600',
                item.readonly ? 'i-lucide-lock cursor-not-allowed opacity-45' : 'i-lucide-ban',
              )}
              onClick={() => {
                if (!item.readonly) onDelete()
              }}
              title={item.readonly ? '内置壁纸不可删除' : '删除'}
            />
          </div>
        </div>
      </motion.div>
    </div>
  </motion.div>
)

const WallpaperTuningEditor = ({
  kind,
  value,
  onChangeKey,
}: {
  /** 壁纸类型。 */
  kind: DesktopWallpaperKind
  /** 当前配置。 */
  value: WallpaperTuningValue
  /** 更新字段。 */
  onChangeKey: (key: string, value: unknown) => void
}) => {
  if (kind === 'image') {
    return (
      <div className="grid gap-3">
        <Target.group
          inline
          mini
          onChange={(fit) => onChangeKey('fit', fit)}
          title="填充"
          value={(value.fit as string | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.image.fit}
        >
          {FIT_OPTIONS.map((item) => (
            <Target key={item.value} tagkey={item.value} title={item.label} />
          ))}
        </Target.group>
        <Target.group
          inline
          mini
          onChange={(position) => onChangeKey('position', position)}
          title="位置"
          value={(value.position as string | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.image.position}
        >
          {POSITION_OPTIONS.map((item) => (
            <Target key={item.value} tagkey={item.value} title={item.label} />
          ))}
        </Target.group>
        <Target.group
          inline
          mini
          onChange={(repeat) => onChangeKey('repeat', repeat)}
          title="重复"
          value={(value.repeat as string | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.image.repeat}
        >
          {REPEAT_OPTIONS.map((item) => (
            <Target key={item.value} tagkey={item.value} title={item.label} />
          ))}
        </Target.group>
        <DSlider
          max={40}
          min={0}
          onChange={(blur) => onChangeKey('blur', toNumber(blur))}
          step={1}
          title="模糊"
          unit="px"
          value={(value.blur as number | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.image.blur}
        />
      </div>
    )
  }

  if (kind === 'video') {
    return (
      <div className="grid gap-3">
        <Target.group
          inline
          mini
          onChange={(fit) => onChangeKey('fit', fit)}
          title="填充"
          value={(value.fit as string | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.video.fit}
        >
          {FIT_OPTIONS.map((item) => (
            <Target key={item.value} tagkey={item.value} title={item.label} />
          ))}
        </Target.group>
        <DSwitch
          inline
          onChange={(muted) => onChangeKey('muted', muted)}
          title="静音"
          value={(value.muted as boolean | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.video.muted}
        />
        <DSwitch
          inline
          onChange={(loop) => onChangeKey('loop', loop)}
          title="循环"
          value={(value.loop as boolean | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.video.loop}
        />
        <DSlider
          max={200}
          min={50}
          onChange={(zoom) => onChangeKey('zoom', toNumber(zoom) / 100)}
          step={1}
          title="缩放"
          unit="%"
          value={Math.round(((value.zoom as number | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.video.zoom) * 100)}
        />
        <DSlider
          max={40}
          min={0}
          onChange={(blur) => onChangeKey('blur', toNumber(blur))}
          step={1}
          title="模糊"
          unit="px"
          value={(value.blur as number | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.video.blur}
        />
        <DSlider
          max={100}
          min={0}
          onChange={(volume) => onChangeKey('volume', toNumber(volume) / 100)}
          step={1}
          title="音量"
          unit="%"
          value={Math.round(((value.volume as number | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.video.volume) * 100)}
        />
        <DSlider
          max={200}
          min={25}
          onChange={(playbackRate) => onChangeKey('playbackRate', toNumber(playbackRate) / 100)}
          step={5}
          title="倍速"
          unit="%"
          value={Math.round(((value.playbackRate as number | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.video.playbackRate) * 100)}
        />
      </div>
    )
  }

  return (
    <div className="grid gap-3">
      <DSwitch
        inline
        onChange={(allowAudio) => onChangeKey('allowAudio', allowAudio)}
        title="允许音频"
        value={(value.allowAudio as boolean | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.web.allowAudio}
      />
      <DSwitch
        inline
        onChange={(allowInteraction) => onChangeKey('allowInteraction', allowInteraction)}
        title="允许交互"
        value={(value.allowInteraction as boolean | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.web.allowInteraction}
      />
      <DSlider
        max={200}
        min={50}
        onChange={(zoom) => onChangeKey('zoom', toNumber(zoom) / 100)}
        step={1}
        title="缩放"
        unit="%"
        value={Math.round(((value.zoom as number | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.web.zoom) * 100)}
      />
      <Target.group
        inline
        mini
        onChange={(sandbox) => onChangeKey('sandbox', sandbox)}
        title="沙盒"
        value={(value.sandbox as string | undefined) ?? DEFAULT_WALLPAPER_CONFIG.defaults.web.sandbox}
      >
        <Target tagkey="restricted" title="严格" />
        <Target tagkey="relaxed" title="宽松" />
      </Target.group>
    </div>
  )
}

const PlaylistSortModal = ({
  open,
  ids,
  items,
  wallpaper,
  activeId,
  onClose,
  onSave,
}: {
  /** 是否打开排序弹窗。 */
  open: boolean
  /** 当前播放队列 ID。 */
  ids: string[]
  /** 壁纸字典。 */
  items: Record<string, DesktopWallpaperItem>
  /** 壁纸配置。 */
  wallpaper: DesktopWallpaperConfig
  /** 当前壁纸 ID。 */
  activeId: string | null
  /** 关闭弹窗。 */
  onClose: () => void
  /** 保存排序。 */
  onSave: (ids: string[]) => void
}) => {
  const stableIds = useMemo(() => ids.filter((id) => !!items[id]), [ids, items])
  const [orderedIds, setOrderedIds] = useState<string[]>(stableIds)

  useEffect(() => {
    if (!open) return
    setOrderedIds(stableIds)
  }, [open, stableIds])

  const handleSave = () => {
    onSave(orderedIds.filter((id) => !!items[id]))
    onClose()
  }

  return (
    <AppModal
      childrenClassName="px-5 pb-5"
      className="w-[min(92vw,720px)]"
      onClose={onClose}
      open={open}
      title="播放队列排序"
    >
      <div className="h-[min(58vh,460px)] overflow-hidden">
        {orderedIds.length === 0 ? (
          <div className="grid h-full place-items-center text-sm text-muted-foreground">
            队列为空
          </div>
        ) : (
          <Reorder.Group
            axis="y"
            className="flex h-full flex-col gap-2 overflow-x-hidden overflow-y-auto px-0.5 py-0.5 pr-1"
            onReorder={setOrderedIds}
            values={orderedIds}
          >
            {orderedIds.map((id, index) => {
              const item = items[id]
              if (!item) return null

              return (
                <Reorder.Item
                  className="flex w-full cursor-grab items-center gap-3 rounded-xl bg-background p-2 shadow-sm active:cursor-grabbing"
                  key={id}
                  value={id}
                  whileDrag={{
                    scale: 1.01,
                    zIndex: 20,
                  }}
                >
                  <div className="w-7 shrink-0 text-center text-xs text-muted-foreground">
                    {index + 1}
                  </div>
                  <WallpaperPreview
                    className="h-14 w-25 shrink-0 rounded-lg border-0"
                    item={item}
                    wallpaper={wallpaper}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-foreground">
                      {item.name || '未命名'}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{getKindLabel(item.kind)}</span>
                      {activeId === item.id ? <span className="text-primary">当前使用</span> : null}
                    </div>
                  </div>
                  <span className="i-lucide-grip-vertical shrink-0 text-lg text-muted-foreground" />
                </Reorder.Item>
              )
            })}
          </Reorder.Group>
        )}
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose} type="button" variant="outline">
          取消
        </Button>
        <Button onClick={() => setOrderedIds(stableIds)} type="button" variant="secondary">
          重置
        </Button>
        <Button disabled={orderedIds.length < 2} onClick={handleSave} type="button">
          保存排序
        </Button>
      </div>
    </AppModal>
  )
}

const PlaylistBar = ({
  ids,
  items,
  wallpaper,
  activeId,
  mode,
  switchMode,
  intervalMs,
  onSelect,
  onPrev,
  onNext,
  onToggleMode,
  onSwitchMode,
  onIntervalMs,
  onRemove,
  onOpenSort,
}: {
  /** 播放列表 ID。 */
  ids: string[]
  /** 壁纸字典。 */
  items: Record<string, DesktopWallpaperItem>
  /** 壁纸配置。 */
  wallpaper: DesktopWallpaperConfig
  /** 当前壁纸 ID。 */
  activeId: string | null
  /** 播放模式。 */
  mode: DesktopWallpaperConfig['strategy']['mode']
  /** 切换模式。 */
  switchMode: NonNullable<DesktopWallpaperConfig['strategy']['playlist']>['switchMode']
  /** 切换间隔。 */
  intervalMs?: number
  /** 选择壁纸。 */
  onSelect: (id: string) => void
  /** 上一张。 */
  onPrev: () => void
  /** 下一张。 */
  onNext: () => void
  /** 开关播放列表模式。 */
  onToggleMode: (enabled: boolean) => void
  /** 设置切换模式。 */
  onSwitchMode: (mode: NonNullable<DesktopWallpaperConfig['strategy']['playlist']>['switchMode']) => void
  /** 设置间隔。 */
  onIntervalMs: (ms: number | undefined) => void
  /** 从队列移除。 */
  onRemove: (id: string) => void
  /** 打开排序。 */
  onOpenSort: () => void
}) => {
  const stableIds = useMemo(() => ids.filter((id) => !!items[id]), [ids, items])
  const isPlaylist = mode === 'playlist'
  const effectiveSwitchMode = switchMode === 'manual' ? 'interval' : switchMode

  return (
    <div className="border-t px-3 py-1">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <div className="flex min-h-6 items-center gap-3">
          <div className="text-xs font-semibold text-foreground">播放队列</div>
          <div className="flex items-center gap-2">
            <Switch checked={isPlaylist} onCheckedChange={onToggleMode} size="sm" />
            <div className="text-xs text-foreground/80">开启轮播</div>
          </div>
          {isPlaylist ? (
            <div className="flex h-6 items-center gap-2">
              <Select value={effectiveSwitchMode} onValueChange={(value) => onSwitchMode(value as NonNullable<DesktopWallpaperConfig['strategy']['playlist']>['switchMode'])}>
                <SelectTrigger className="!h-6 !min-h-6 w-32 rounded-md px-2 py-0 text-[11px] leading-none shadow-none [&_svg]:size-3" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="z-[4000]">
                  <SelectGroup>
                    <SelectLabel>切换模式</SelectLabel>
                    <SelectItem value="interval">定时(最低5秒)</SelectItem>
                    <SelectItem value="randomOnOpen">打开随机</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              {effectiveSwitchMode === 'interval' ? (
                <div className="flex h-6 w-28 items-center rounded-md border border-input px-2 text-[11px] leading-none">
                  <input
                    className="h-full min-w-0 flex-1 bg-transparent py-0 text-[11px] leading-none outline-none"
                    onChange={(event) => {
                      const seconds = Math.max(5, Number(event.target.value || 0))
                      onIntervalMs(seconds * 1000)
                    }}
                    type="number"
                    value={Math.floor((intervalMs ?? 300000) / 1000)}
                  />
                  <span className="text-muted-foreground">秒</span>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="flex h-6 items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-md">
            <Button className="rounded-r-none" onClick={onPrev} size="xs" type="button" variant="secondary">
              上一张
            </Button>
            <Button className="rounded-l-none" onClick={onNext} size="xs" type="button" variant="secondary">
              下一张
            </Button>
          </div>
          <Button
            onClick={onOpenSort}
            size="xs"
            type="button"
            variant="secondary"
          >
            排序
          </Button>
        </div>
      </div>

      {stableIds.length === 0 ? (
        <div className="mt-2 flex h-20 items-center justify-center text-center text-sm text-muted-foreground">
          队列为空
        </div>
      ) : (
        <div className="overflow-x-auto pt-2">
          <div className="inline-flex gap-2 whitespace-nowrap pb-1">
            {stableIds.map((id) => (
              <div
                className={cn(
                  'relative shrink-0 rounded-sm border-2 border-transparent bg-black transition-colors',
                  activeId === id ? 'border-primary' : 'border-zinc-200',
                )}
                key={id}
                onClick={() => onSelect(id)}
              >
                <span
                  className="absolute -right-1.5 -top-1.5 z-10 flex size-4.5 cursor-pointer items-center justify-center rounded-full bg-background text-foreground shadow"
                  onClick={(event) => {
                    event.stopPropagation()
                    onRemove(id)
                  }}
                  title="移除队列"
                >
                  <i className="i-lucide-minus" />
                </span>
                <WallpaperPreview
                  className="h-18 w-32 rounded-sm border-0"
                  item={items[id]}
                  wallpaper={wallpaper}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

const PlaylistPage = ({
  profile,
  onEdit,
}: {
  /** 当前桌面档案。 */
  profile: DesktopProfile
  /** 编辑壁纸。 */
  onEdit: (id: string) => void
}) => {
  const setActiveWallpaper = useDesktopProfileStore((state) => state.setActiveWallpaper)
  const removeWallpaperItem = useDesktopProfileStore((state) => state.removeWallpaperItem)
  const toggleWallpaperInPlaylist = useDesktopProfileStore((state) => state.toggleWallpaperInPlaylist)
  const setWallpaperMode = useDesktopProfileStore((state) => state.setWallpaperMode)
  const setWallpaperPlaylistIds = useDesktopProfileStore((state) => state.setWallpaperPlaylistIds)
  const setWallpaperPlaylistSwitchMode = useDesktopProfileStore((state) => state.setWallpaperPlaylistSwitchMode)
  const setWallpaperPlaylistIntervalMs = useDesktopProfileStore((state) => state.setWallpaperPlaylistIntervalMs)
  const [selectionMode, setSelectionMode] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const items = useMemo(
    () => Object.values(profile.wallpaper.items).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    [profile.wallpaper.items],
  )
  const visibleIds = useMemo(() => items.map((item) => item.id), [items])
  const playlist = profile.wallpaper.strategy.playlist ?? { ids: [], switchMode: 'manual' as const, intervalMs: 300000 }
  const playlistSet = useMemo(() => new Set(playlist.ids), [playlist.ids])

  const selectWallpaperOffset = (offset: 1 | -1) => {
    if (items.length === 0) return
    const currentIndex = Math.max(0, items.findIndex((item) => item.id === profile.wallpaper.strategy.activeId))
    const nextIndex = (currentIndex + offset + items.length) % items.length
    const nextItem = items[nextIndex]
    if (nextItem) setActiveWallpaper(nextItem.id)
  }

  const handleDelete = (item: DesktopWallpaperItem) => {
    if (item.readonly) return
    const modal = AppModal.show({
      title: '删除壁纸',
      className: 'w-[min(90vw,420px)]',
      content: (
        <div className="grid gap-4">
          <div className="text-sm leading-6 text-foreground/80">
            确定删除「{item.name || '未命名'}」吗？本地上传资源也会一起删除。
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => modal.close()} type="button" variant="outline">
              取消
            </Button>
            <Button
              onClick={() => {
                removeWallpaperItem(item.id)
                modal.close()
              }}
              type="button"
              variant="destructive"
            >
              删除
            </Button>
          </div>
        </div>
      ),
      origin: 'center',
    })
  }

  return (
    <div className="relative h-full">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 px-4 pt-2">
          <div className="text-base font-semibold text-foreground">收藏列表</div>
          <div className="flex items-center justify-between gap-3 px-2 py-1">
            {selectionMode ? (
              <div className="flex items-center gap-2 text-xs text-foreground/80">
                <button
                  className="cursor-pointer hover:text-foreground"
                  onClick={() => setWallpaperPlaylistIds(Array.from(new Set([...playlist.ids, ...visibleIds])))}
                  type="button"
                >
                  全选
                </button>
                <div className="h-3 w-px bg-border" />
                <button
                  className="cursor-pointer hover:text-foreground"
                  onClick={() => {
                    const current = new Set(playlist.ids)
                    const keep = playlist.ids.filter((id) => !visibleIds.includes(id))
                    const toggled = visibleIds.filter((id) => !current.has(id))
                    setWallpaperPlaylistIds(Array.from(new Set([...keep, ...toggled])))
                  }}
                  type="button"
                >
                  反选
                </button>
                <div className="h-3 w-px bg-border" />
                <button
                  className="cursor-pointer hover:text-foreground"
                  onClick={() => {
                    setWallpaperPlaylistIds([])
                    setWallpaperMode('single')
                  }}
                  type="button"
                >
                  清空
                </button>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <label className="select-none text-xs text-foreground/80" htmlFor="wallpaper-check-mode">
                选择模式
              </label>
              <Switch
                checked={selectionMode}
                id="wallpaper-check-mode"
                onCheckedChange={setSelectionMode}
                size="sm"
              />
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">暂无壁纸</div>
          ) : (
            <div className="grid grid-cols-3 gap-4">
              {items.map((item) => (
                <WallpaperCard
                  active={profile.wallpaper.strategy.activeId === item.id}
                  checked={playlistSet.has(item.id)}
                  item={item}
                  key={item.id}
                  onApply={() => setActiveWallpaper(item.id)}
                  onDelete={() => handleDelete(item)}
                  onEdit={() => onEdit(item.id)}
                  onToggleChecked={() => toggleWallpaperInPlaylist(item.id, !playlistSet.has(item.id))}
                  selectionMode={selectionMode}
                  wallpaper={profile.wallpaper}
                />
              ))}
            </div>
          )}
        </div>

        <PlaylistBar
          activeId={profile.wallpaper.strategy.activeId}
          ids={playlist.ids}
          intervalMs={playlist.intervalMs}
          items={profile.wallpaper.items}
          mode={profile.wallpaper.strategy.mode}
          onIntervalMs={(intervalMs) => {
            if (intervalMs !== undefined) setWallpaperPlaylistIntervalMs(intervalMs)
          }}
          onNext={() => selectWallpaperOffset(1)}
          onPrev={() => selectWallpaperOffset(-1)}
          onRemove={(id) => toggleWallpaperInPlaylist(id, false)}
          onSelect={setActiveWallpaper}
          onOpenSort={() => setSortOpen(true)}
          onSwitchMode={setWallpaperPlaylistSwitchMode}
          onToggleMode={(enabled) => {
            if (enabled && playlist.switchMode === 'manual') {
              setWallpaperPlaylistSwitchMode('interval')
            }
            setWallpaperMode(enabled ? 'playlist' : 'single')
          }}
          switchMode={playlist.switchMode}
          wallpaper={profile.wallpaper}
        />
      </div>
      <PlaylistSortModal
        activeId={profile.wallpaper.strategy.activeId}
        ids={playlist.ids}
        items={profile.wallpaper.items}
        onClose={() => setSortOpen(false)}
        onSave={setWallpaperPlaylistIds}
        open={sortOpen}
        wallpaper={profile.wallpaper}
      />
    </div>
  )
}

const CustomPage = ({
  profile,
  editingId,
  onEditingIdChange,
  onBulkImported,
}: {
  /** 当前桌面档案。 */
  profile: DesktopProfile
  /** 正在编辑的壁纸 ID。 */
  editingId: string | null
  /** 切换编辑项。 */
  onEditingIdChange: (id: string | null) => void
  /** 批量导入完成。 */
  onBulkImported: () => void
}) => {
  const addWallpaperItem = useDesktopProfileStore((state) => state.addWallpaperItem)
  const updateWallpaperItem = useDesktopProfileStore((state) => state.updateWallpaperItem)
  const setActiveWallpaper = useDesktopProfileStore((state) => state.setActiveWallpaper)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [draft, setDraft] = useState<WallpaperDraft>(() => createDraft())
  const [error, setError] = useState('')
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState('')
  const [bulkImportFiles, setBulkImportFiles] = useState<File[]>([])
  const [bulkImporting, setBulkImporting] = useState(false)

  const resetDraftState = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    setDraft(createDraft())
    setError('')
  }

  const exitEditing = () => {
    onEditingIdChange(null)
    resetDraftState()
  }

  const draftItem = useMemo<DesktopWallpaperItem | null>(() => {
    const now = Date.now()
    const common = {
      id: draft.id,
      name: draft.name || '自定义壁纸',
      origin: 'custom' as const,
      tuning: draft.tuning,
      createdAt: now,
      updatedAt: now,
    }

    if (draft.kind === 'web') {
      return {
        ...common,
        kind: 'web',
        source: 'url',
        url: draft.url,
        tuning: draft.tuning as DesktopWebWallpaperTuning | undefined,
      }
    }

    if (draft.source === 'upload') {
      if (draft.kind === 'video') {
        return {
          ...common,
          kind: 'video',
          source: 'upload',
          localKey: draft.file ? undefined : draft.localKey,
          tuning: draft.tuning as DesktopVideoWallpaperTuning | undefined,
        }
      }

      return {
        ...common,
        kind: 'image',
        source: 'upload',
        localKey: draft.file ? undefined : draft.localKey,
        tuning: draft.tuning as DesktopImageWallpaperTuning | undefined,
      }
    }

    if (draft.kind === 'video') {
      return {
        ...common,
        kind: 'video',
        source: 'url',
        url: draft.url,
        tuning: draft.tuning as DesktopVideoWallpaperTuning | undefined,
      }
    }

    return {
      ...common,
      kind: 'image',
      source: 'url',
      url: draft.url,
      tuning: draft.tuning as DesktopImageWallpaperTuning | undefined,
    }
  }, [draft])

  const effectiveTuning = useMemo(() => {
    if (!draftItem) return profile.wallpaper.defaults[draft.kind]
    return resolveAnyWallpaperTuning(profile.wallpaper.defaults, draftItem)
  }, [draft.kind, draftItem, profile.wallpaper.defaults])

  useEffect(() => {
    if (!editingId) {
      setDraft(createDraft())
      setError('')
      return
    }

    const item = profile.wallpaper.items[editingId]
    if (!item) return
    setDraft(createDraftFromItem(item))
    setError('')
  }, [editingId, profile.wallpaper.items])

  useEffect(() => {
    if (!draft.file) {
      setUploadPreviewUrl('')
      return
    }

    const nextUrl = URL.createObjectURL(draft.file)
    setUploadPreviewUrl(nextUrl)

    return () => {
      URL.revokeObjectURL(nextUrl)
    }
  }, [draft.file])

  const executeBulkImportFiles = async (files: File[]) => {
    setError('')
    setBulkImporting(true)
    const failedFiles: string[] = []

    try {
      for (const file of files) {
        const result = await assetsRepository.saveAsset({
          type: 'wallpaper',
          name: file.name,
          blob: file,
        })

        if (!result.success) {
          console.error('批量导入本地壁纸资源失败', {
            fileName: file.name,
            error: result.error,
          })
          failedFiles.push(file.name)
          continue
        }

        const now = Date.now()
        const item: DesktopImageWallpaper = {
          id: createWallpaperId(),
          name: inferNameFromFile(file.name),
          kind: 'image',
          source: 'upload',
          localKey: result.data,
          origin: 'custom',
          createdAt: now,
          updatedAt: now,
        }

        if (!addWallpaperItem(item)) {
          console.error('批量导入壁纸失败，写入 profile 失败', item)
          failedFiles.push(file.name)
          await assetsRepository.removeAsset(result.data)
        }
      }

      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }

      setBulkImportFiles([])
      exitEditing()

      if (failedFiles.length > 0) {
        setError(`部分图片导入失败：${failedFiles.slice(0, 3).join('、')}${failedFiles.length > 3 ? '…' : ''}`)
        return
      }

      onBulkImported()
    } finally {
      setBulkImporting(false)
    }
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (draft.kind === 'web') {
      event.target.value = ''
      return
    }

    if (files.length > 1) {
      if (draft.kind !== 'image') {
        setError('视频壁纸暂不支持批量导入')
        event.target.value = ''
        return
      }

      const invalidFile = files.find((file) => !isImageFile(file))
      if (invalidFile) {
        setError(`批量导入仅支持图片文件：${invalidFile.name}`)
        event.target.value = ''
        return
      }

      setError('')
      setBulkImportFiles(files)
      event.target.value = ''
      return
    }

    const file = files[0] ?? null
    if (file && draft.kind === 'image' && !isImageFile(file)) {
      setError(`请选择图片文件：${file.name}`)
      event.target.value = ''
      return
    }

    if (file && draft.kind === 'video') {
      if (!isVideoFile(file)) {
        setError(`请选择 mp4 或 webm 视频文件：${file.name}`)
        event.target.value = ''
        return
      }

      if (isOversizedVideoFile(file)) {
        setError(`视频不能超过 ${formatFileSize(DEFAULT_WALLPAPER_UPLOAD_LIMITS.videoMaxBytes)}：${file.name}`)
        event.target.value = ''
        return
      }
    }

    setError('')
    setDraft((current) => ({
      ...current,
      file,
      source: 'upload',
      name: file && !current.name.trim() ? inferNameFromFile(file.name) : current.name,
    }))
    event.target.value = ''
  }

  const setTuningKey = (key: string, value: unknown) => {
    setDraft((current) => ({
      ...current,
      tuning: {
        ...(current.tuning ?? {}),
        [key]: value,
      },
    }))
  }

  const clearTuning = () => {
    setDraft((current) => ({
      ...current,
      tuning: undefined,
    }))
  }

  const handleSave = async (continueAdding = false) => {
    setError('')
    const now = Date.now()
    const exists = !!profile.wallpaper.items[draft.id]
    let item: DesktopWallpaperItem | null = null
    let createdLocalKey: string | null = null

    if (draft.kind === 'web') {
      const normalizedUrl = normalizeUrl(draft.url)
      if (!normalizedUrl) {
        setError('请输入有效网页地址')
        return
      }

      item = {
        id: draft.id,
        name: draft.name.trim() || inferNameFromUrl(normalizedUrl),
        kind: 'web',
        source: 'url',
        url: normalizedUrl,
        origin: 'custom',
        tuning: draft.tuning as DesktopWebWallpaperTuning | undefined,
        createdAt: now,
        updatedAt: now,
      }
    } else if (draft.source === 'upload') {
      let localKey = draft.localKey
      if (draft.file) {
        if (draft.kind === 'video') {
          if (!isVideoFile(draft.file)) {
            setError(`请选择 mp4 或 webm 视频文件：${draft.file.name}`)
            return
          }

          if (isOversizedVideoFile(draft.file)) {
            setError(`视频不能超过 ${formatFileSize(DEFAULT_WALLPAPER_UPLOAD_LIMITS.videoMaxBytes)}`)
            return
          }
        }

        const result = await assetsRepository.saveAsset({
          type: 'wallpaper',
          name: draft.file.name,
          blob: draft.file,
        })
        if (!result.success) {
          setError(result.error)
          return
        }
        localKey = result.data
        createdLocalKey = result.data
      }

      if (!localKey) {
        setError(`请上传本地${getKindLabel(draft.kind)}`)
        return
      }

      item = draft.kind === 'video'
        ? {
            id: draft.id,
            name: draft.name.trim() || (draft.file ? inferNameFromFile(draft.file.name) : '自定义视频壁纸'),
            kind: 'video',
            source: 'upload',
            localKey,
            origin: 'custom',
            tuning: draft.tuning as DesktopVideoWallpaperTuning | undefined,
            createdAt: now,
            updatedAt: now,
          }
        : {
            id: draft.id,
            name: draft.name.trim() || (draft.file ? inferNameFromFile(draft.file.name) : '自定义壁纸'),
            kind: 'image',
            source: 'upload',
            localKey,
            origin: 'custom',
            tuning: draft.tuning as DesktopImageWallpaperTuning | undefined,
            createdAt: now,
            updatedAt: now,
          }
    } else {
      const normalizedUrl = normalizeUrl(draft.url)
      if (!normalizedUrl) {
        setError(`请输入有效${getKindLabel(draft.kind)}地址`)
        return
      }

      item = draft.kind === 'video'
        ? {
            id: draft.id,
            name: draft.name.trim() || inferNameFromUrl(normalizedUrl),
            kind: 'video',
            source: 'url',
            url: normalizedUrl,
            origin: 'custom',
            tuning: draft.tuning as DesktopVideoWallpaperTuning | undefined,
            createdAt: now,
            updatedAt: now,
          }
        : {
            id: draft.id,
            name: draft.name.trim() || inferNameFromUrl(normalizedUrl),
            kind: 'image',
            source: 'url',
            url: normalizedUrl,
            origin: 'custom',
            tuning: draft.tuning as DesktopImageWallpaperTuning | undefined,
            createdAt: now,
            updatedAt: now,
          }
    }

    const success = exists
      ? updateWallpaperItem(item.id, item)
      : addWallpaperItem(item)

    if (!success) {
      if (createdLocalKey) {
        const removeResult = await assetsRepository.removeAsset(createdLocalKey)
        if (!removeResult.success) {
          console.error('保存壁纸失败后清理临时资源失败', removeResult.error)
        }
      }
      setError('保存壁纸失败')
      return
    }

    setActiveWallpaper(item.id)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }

    if (continueAdding) {
      exitEditing()
      return
    }

    onEditingIdChange(item.id)
    setDraft(createDraftFromItem(item))
  }

  return (
    <>
      <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-6 pt-4">
        <Tabs
          onValueChange={(kind) => {
            const nextKind = kind as DesktopWallpaperKind
            setDraft((current) => ({
              ...current,
              kind: nextKind,
              source: nextKind === 'web' ? 'url' : current.source,
              url: '',
              file: null,
              localKey: undefined,
              tuning: undefined,
            }))
          }}
          value={draft.kind}
        >
          <TabsList className="grid w-60 grid-cols-3">
            <TabsTrigger value="image">图片</TabsTrigger>
            <TabsTrigger value="video">视频</TabsTrigger>
            <TabsTrigger value="web">网页</TabsTrigger>
          </TabsList>
        </Tabs>
        {editingId ? (
          <Button onClick={exitEditing} size="sm" type="button" variant="outline">
            退出编辑
          </Button>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 px-6 py-5">
        <div className="grid h-full min-h-0 grid-cols-[1fr_360px] gap-6">
          <div className="flex min-h-0 flex-col gap-2">
            <div className="relative h-50">
              {draftItem ? (
                <WallpaperPreview
                  className="h-full w-full rounded-3xl"
                  item={
                    uploadPreviewUrl
                      ? {
                        ...draftItem,
                        source: 'url',
                        url: uploadPreviewUrl,
                      }
                      : draftItem
                  }
                  wallpaper={profile.wallpaper}
                />
              ) : (
                <div className="grid size-full place-items-center rounded-3xl bg-muted text-sm text-muted-foreground">
                  {getKindLabel(draft.kind)}壁纸后续支持
                </div>
              )}
              {draft.kind !== 'web' && draft.source === 'upload' ? (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                  <input
                    accept={getUploadAccept(draft.kind)}
                    className="hidden"
                    onChange={handleFileChange}
                    multiple={draft.kind === 'image'}
                    ref={fileInputRef}
                    type="file"
                  />
                  <Button
                    className="pointer-events-auto"
                    onClick={() => fileInputRef.current?.click()}
                    type="button"
                    variant="secondary"
                  >
                    {getUploadText(draft)}
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 rounded-2xl border bg-background p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-foreground">来源</div>
                <div className="text-xs text-foreground/60">收藏用于筛选/市场预留</div>
              </div>

              {draft.kind !== 'web' ? (
                <>
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={() => setDraft((current) => ({
                        ...current,
                        source: 'upload',
                        file: null,
                        localKey: undefined,
                      }))}
                      size="sm"
                      type="button"
                      variant={draft.source === 'upload' ? 'default' : 'secondary'}
                    >
                      本地
                    </Button>
                    <Button
                      onClick={() => setDraft((current) => ({
                        ...current,
                        source: 'url',
                        file: null,
                        localKey: undefined,
                      }))}
                      size="sm"
                      type="button"
                      variant={draft.source === 'url' ? 'default' : 'secondary'}
                    >
                      在线
                    </Button>
                  </div>

                  {draft.source === 'url' ? (
                    <Input
                      onChange={(event) => setDraft((current) => ({ ...current, url: event.target.value }))}
                      placeholder={`${getKindLabel(draft.kind)}地址（必填）`}
                      value={draft.url}
                    />
                  ) : (
                    <div className="truncate text-xs text-foreground/60" title={draft.file?.name || draft.localKey || undefined}>
                      {draft.file
                        ? `${draft.file.name}${draft.kind === 'video' ? ` · ${formatFileSize(draft.file.size)}` : ''}`
                        : draft.localKey || '未上传'}
                    </div>
                  )}
                </>
              ) : (
                <Input
                  onChange={(event) => setDraft((current) => ({ ...current, source: 'url', url: event.target.value }))}
                  placeholder="网页地址（必填）"
                  value={draft.url}
                />
              )}

              <Input
                onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                placeholder="名称（可选，不填自动生成）"
                value={draft.name}
              />

              <Button onClick={clearTuning} type="button">
                清除全部配置（跟随全局）
              </Button>
            </div>
          </div>

          <div className="scrollbar-thin relative z-10 h-full min-h-0 overflow-y-auto pr-1">
            <div className="grid gap-4">
              <div className="grid gap-4 rounded-2xl border bg-background p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-semibold text-foreground">壁纸配置</div>
                  {draft.kind === 'image' ? (
                    <div className="flex items-center gap-2">
                      <div className="text-xs text-foreground/60">壁纸颜色</div>
                      <ColorPicker
                        onChange={(background) => setTuningKey('background', background)}
                        title="壁纸颜色"
                        value={(effectiveTuning as Required<DesktopImageWallpaperTuning>).background}
                      />
                    </div>
                  ) : null}
                </div>
                <WallpaperTuningEditor
                  kind={draft.kind}
                  onChangeKey={setTuningKey}
                  value={effectiveTuning}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 px-6 pb-5">
        {error ? <div className="mr-auto text-sm text-destructive">{error}</div> : null}
        <Button onClick={resetDraftState} type="button" variant="outline">
          重置
        </Button>
        <Button onClick={() => void handleSave(true)} type="button" variant="secondary">
          保存并继续
        </Button>
        <Button onClick={() => void handleSave()} type="button">
          保存
        </Button>
      </div>
      </div>
      <AppModal
        className="w-[min(90vw,460px)]"
        onClose={() => {
          if (bulkImporting) return
          setBulkImportFiles([])
        }}
        open={bulkImportFiles.length > 0}
        title="批量导入壁纸"
      >
        <div className="grid gap-4">
          <div className="text-sm text-foreground">
            检测到选择了 {bulkImportFiles.length} 张图片，是否全部导入到壁纸库？
          </div>
          <div className="max-h-36 overflow-y-auto rounded-lg bg-muted/55 p-3 text-xs text-muted-foreground">
            {bulkImportFiles.slice(0, 8).map((file) => (
              <div className="truncate" key={`${file.name}:${file.lastModified}`}>
                {file.name}
              </div>
            ))}
            {bulkImportFiles.length > 8 ? (
              <div className="mt-1">还有 {bulkImportFiles.length - 8} 张图片...</div>
            ) : null}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              disabled={bulkImporting}
              onClick={() => setBulkImportFiles([])}
              type="button"
              variant="outline"
            >
              取消
            </Button>
            <Button
              disabled={bulkImporting}
              onClick={() => void executeBulkImportFiles(bulkImportFiles)}
              type="button"
            >
              {bulkImporting ? '导入中...' : '确认导入'}
            </Button>
          </div>
        </div>
      </AppModal>
    </>
  )
}

/** 壁纸管理面板，结构按旧项目 WallPaperPanel 复刻。 */
export const WallpaperManagerModal = ({ open, onClose, profile }: WallpaperManagerModalProps) => {
  const [route, setRoute] = useState<WallpaperPanelRoute>('playlist')
  const [editingId, setEditingId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setRoute('playlist')
    setEditingId(null)
  }, [open])

  const renderContent = (): ReactNode => {
    if (route === 'playlist') {
      return (
        <PlaylistPage
          onEdit={(id) => {
            setRoute('custom')
            setEditingId(id)
          }}
          profile={profile}
        />
      )
    }

    if (route === 'custom') {
      return (
        <CustomPage
          editingId={editingId}
          onBulkImported={() => {
            setRoute('playlist')
            setEditingId(null)
          }}
          onEditingIdChange={setEditingId}
          profile={profile}
        />
      )
    }

    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        在线壁纸功能建设中，敬请期待
      </div>
    )
  }

  return (
    <AppModal
      childrenClassName="h-full p-0 overflow-hidden"
      className="h-[640px] w-[980px] min-w-[980px] max-w-none px-6 py-2"
      onClose={onClose}
      open={open}
      title=""
    >
      <div className="relative flex h-full">
        <ConfigSidebarNav
          onChange={(nextRoute) => {
            setRoute(nextRoute)
            if (nextRoute !== 'custom') setEditingId(null)
          }}
          value={route}
        />
        <div className="h-full min-w-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              animate={routeMotion.animate}
              className="h-full"
              exit={routeMotion.exit}
              initial={routeMotion.initial}
              key={route}
              transition={{ duration: 0.18 }}
            >
              {renderContent()}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </AppModal>
  )
}
