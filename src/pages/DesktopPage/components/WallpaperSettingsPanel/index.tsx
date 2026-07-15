import { useState, type ReactNode } from 'react'

import ColorPicker from '@/components/ColorPicker'
import DSlider from '@/components/DSlider'
import DSwitch from '@/components/DSwitch'
import Target from '@/components/Target'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getActiveWallpaperItem, resolveWallpaperTuning } from '@/lib/desktop-core'
import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl'
import type {
  DesktopImageWallpaperTuning,
  DesktopProfile,
  DesktopWallpaperConfig,
  DesktopWallpaperFit,
  DesktopWallpaperKind,
  DesktopWallpaperPosition,
  DesktopWallpaperRepeat,
  DesktopWebWallpaperTuning,
  DesktopVideoWallpaperTuning,
} from '@/types/desktop'
import { cn } from '@/utils'

type WallpaperSettingsPanelProps = {
  /** 当前桌面档案。 */
  profile: DesktopProfile
  /** 更新某类壁纸全局默认参数。 */
  updateWallpaperDefaults: <K extends DesktopWallpaperKind>(
    kind: K,
    patch: Partial<DesktopWallpaperConfig['defaults'][K]>,
  ) => void
  /** 恢复某类壁纸全局默认参数。 */
  resetWallpaperDefaults: (kind: DesktopWallpaperKind) => void
  /** 打开壁纸管理面板。 */
  onOpenManager: () => void
}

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

const toNumber = (value: string | number) => Number.parseFloat(String(value)) || 0

const getImageSize = (fit: DesktopWallpaperFit) => (fit === 'fill' ? '100% 100%' : fit)

const WallpaperPreview = ({ wallpaper }: { wallpaper: DesktopWallpaperConfig }) => {
  const activeItem = getActiveWallpaperItem(wallpaper)
  const localUrl = useAssetObjectUrl(
    activeItem?.kind === 'image' && activeItem.source === 'upload'
      ? activeItem.localKey
      : undefined,
  )

  if (!activeItem || activeItem.kind !== 'image') {
    return (
      <div className="grid size-full place-items-center bg-background text-sm text-muted-foreground">
        当前类型暂未接入预览
      </div>
    )
  }

  const tuning = resolveWallpaperTuning(wallpaper.defaults, activeItem)
  const mediaUrl = activeItem.source === 'upload' ? localUrl : activeItem.url
  const blur = Math.max(0, tuning.blur)

  return (
    <div
      className="size-full"
      style={{
        backgroundColor: tuning.background,
        backgroundImage: mediaUrl ? `url(${mediaUrl})` : undefined,
        backgroundPosition: tuning.position,
        backgroundRepeat: tuning.repeat,
        backgroundSize: getImageSize(tuning.fit),
        filter: `blur(${blur}px)`,
        transition:
          'background-color 260ms ease, background-position 260ms ease, filter 260ms ease',
        willChange: 'background-color, background-position, filter',
      }}
    />
  )
}

const Section = ({
  children,
  className,
}: {
  /** 区块内容。 */
  children: ReactNode
  /** 额外类名。 */
  className?: string
}) => (
  <div className={cn('my-4 rounded-lg bg-background p-4 text-foreground shadow-sm', className)}>
    {children}
  </div>
)

const ImageDefaultsEditor = ({
  value,
  onChange,
}: {
  /** 图片壁纸默认参数。 */
  value: Required<DesktopImageWallpaperTuning>
  /** 更新图片壁纸默认参数。 */
  onChange: (patch: Partial<Required<DesktopImageWallpaperTuning>>) => void
}) => (
  <div className="flex flex-col gap-3">
    <div className="flex items-center justify-between gap-3">
      <div className="text-sm text-foreground/80">背景颜色</div>
      <ColorPicker
        onChange={(background) => onChange({ background })}
        title="背景颜色"
        value={value.background}
      />
    </div>
    <Target.group
      inline
      mini
      onChange={(fit) => onChange({ fit: fit as DesktopWallpaperFit })}
      title="填充"
      value={value.fit}
    >
      {FIT_OPTIONS.map((item) => (
        <Target key={item.value} tagkey={item.value} title={item.label} />
      ))}
    </Target.group>
    <Target.group
      inline
      mini
      onChange={(position) => onChange({ position: position as DesktopWallpaperPosition })}
      title="位置"
      value={value.position}
    >
      {POSITION_OPTIONS.map((item) => (
        <Target key={item.value} tagkey={item.value} title={item.label} />
      ))}
    </Target.group>
    <Target.group
      inline
      mini
      onChange={(repeat) => onChange({ repeat: repeat as DesktopWallpaperRepeat })}
      title="重复"
      value={value.repeat}
    >
      {REPEAT_OPTIONS.map((item) => (
        <Target key={item.value} tagkey={item.value} title={item.label} />
      ))}
    </Target.group>
    <DSlider
      max={40}
      min={0}
      onChange={(blur) => onChange({ blur: toNumber(blur) })}
      step={1}
      title="模糊"
      unit="px"
      value={value.blur}
    />
  </div>
)

const VideoDefaultsEditor = ({
  value,
  onChange,
}: {
  /** 视频壁纸默认参数。 */
  value: Required<DesktopVideoWallpaperTuning>
  /** 更新视频壁纸默认参数。 */
  onChange: (patch: Partial<Required<DesktopVideoWallpaperTuning>>) => void
}) => (
  <div className="flex flex-col gap-3">
    <Target.group
      inline
      mini
      onChange={(fit) => onChange({ fit: fit as DesktopWallpaperFit })}
      title="填充"
      value={value.fit}
    >
      {FIT_OPTIONS.map((item) => (
        <Target key={item.value} tagkey={item.value} title={item.label} />
      ))}
    </Target.group>
    <DSwitch inline onChange={(muted) => onChange({ muted })} title="静音" value={value.muted} />
    <DSwitch inline onChange={(loop) => onChange({ loop })} title="循环" value={value.loop} />
    <DSlider
      max={200}
      min={50}
      onChange={(zoom) => onChange({ zoom: toNumber(zoom) / 100 })}
      step={1}
      title="缩放"
      unit="%"
      value={Math.round(value.zoom * 100)}
    />
    <DSlider
      max={40}
      min={0}
      onChange={(blur) => onChange({ blur: toNumber(blur) })}
      step={1}
      title="模糊"
      unit="px"
      value={value.blur}
    />
    <DSlider
      max={100}
      min={0}
      onChange={(volume) => onChange({ volume: toNumber(volume) / 100 })}
      step={1}
      title="音量"
      unit="%"
      value={Math.round(value.volume * 100)}
    />
    <DSlider
      max={200}
      min={25}
      onChange={(playbackRate) => onChange({ playbackRate: toNumber(playbackRate) / 100 })}
      step={5}
      title="倍速"
      unit="%"
      value={Math.round(value.playbackRate * 100)}
    />
  </div>
)

const WebDefaultsEditor = ({
  value,
  onChange,
}: {
  /** 网页壁纸默认参数。 */
  value: Required<DesktopWebWallpaperTuning>
  /** 更新网页壁纸默认参数。 */
  onChange: (patch: Partial<Required<DesktopWebWallpaperTuning>>) => void
}) => (
  <div className="flex flex-col gap-3">
    <DSwitch
      inline
      onChange={(allowAudio) => onChange({ allowAudio })}
      title="允许音频"
      value={value.allowAudio}
    />
    <DSwitch
      inline
      onChange={(allowInteraction) => onChange({ allowInteraction })}
      title="允许交互"
      value={value.allowInteraction}
    />
    <DSlider
      max={200}
      min={50}
      onChange={(zoom) => onChange({ zoom: toNumber(zoom) / 100 })}
      step={1}
      title="缩放"
      unit="%"
      value={Math.round(value.zoom * 100)}
    />
    <Target.group
      inline
      mini
      onChange={(sandbox) =>
        onChange({ sandbox: sandbox as Required<DesktopWebWallpaperTuning>['sandbox'] })
      }
      title="沙盒"
      value={value.sandbox}
    >
      <Target tagkey="restricted" title="严格" />
      <Target tagkey="relaxed" title="宽松" />
    </Target.group>
  </div>
)

/** 设置抽屉内的壁纸配置面板。 */
export const WallpaperSettingsPanel = ({
  profile,
  updateWallpaperDefaults,
  resetWallpaperDefaults,
  onOpenManager,
}: WallpaperSettingsPanelProps) => {
  const [activeKind, setActiveKind] = useState<DesktopWallpaperKind>('image')

  return (
    <>
      <Section>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-base font-semibold">壁纸</div>
          </div>
        </div>
        <div className="group relative aspect-video overflow-hidden rounded-lg bg-black">
          <WallpaperPreview wallpaper={profile.wallpaper} />
          <div
            className="absolute inset-0 grid place-items-center bg-black/36 text-sm font-medium text-white opacity-0 transition-opacity group-hover:opacity-100"
            onClick={onOpenManager}
          >
            <div className="cursor-pointer px-3 py-2 border rounded-sm">管理壁纸</div>
          </div>
        </div>
      </Section>

      <Section>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-base font-semibold">全局壁纸参数</div>
          </div>
          <button
            aria-label="恢复当前类型壁纸默认参数"
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-all hover:-rotate-45 hover:bg-muted hover:text-foreground"
            onClick={() => resetWallpaperDefaults(activeKind)}
            title="恢复默认"
            type="button"
          >
            <span className="i-solar-history-broken text-lg" />
          </button>
        </div>

        <Tabs
          className="mb-4"
          onValueChange={(kind) => setActiveKind(kind as DesktopWallpaperKind)}
          value={activeKind}
        >
          <TabsList className="grid w-full max-w-72 grid-cols-3">
            <TabsTrigger value="image">图片</TabsTrigger>
            <TabsTrigger value="video">视频</TabsTrigger>
            <TabsTrigger value="web">网页</TabsTrigger>
          </TabsList>
        </Tabs>

        {activeKind === 'image' ? (
          <ImageDefaultsEditor
            onChange={(patch) => updateWallpaperDefaults('image', patch)}
            value={profile.wallpaper.defaults.image}
          />
        ) : null}
        {activeKind === 'video' ? (
          <VideoDefaultsEditor
            onChange={(patch) => updateWallpaperDefaults('video', patch)}
            value={profile.wallpaper.defaults.video}
          />
        ) : null}
        {activeKind === 'web' ? (
          <WebDefaultsEditor
            onChange={(patch) => updateWallpaperDefaults('web', patch)}
            value={profile.wallpaper.defaults.web}
          />
        ) : null}
      </Section>
    </>
  )
}
