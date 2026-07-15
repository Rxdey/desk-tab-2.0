import type { SearchEngineItem } from '@/types/desktop'
import { cn } from '@/utils'

import { DesktopIconGlyph, isImageIconConfig } from '../DesktopIconGlyph'

type SearchEngineIconProps = {
  /** 搜索引擎。 */
  engine: SearchEngineItem
  /** 额外类名。 */
  className?: string
}

/** 搜索引擎图标渲染，复用桌面图标的文字/上传/URL 渲染能力。 */
export const SearchEngineIcon = ({ engine, className }: SearchEngineIconProps) => {
  const icon = engine.icon
  const isImageIcon = isImageIconConfig(icon)

  return (
    <span
      className={cn(
        'flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-xl',
        icon.shadow && 'shadow-md shadow-black/12',
        className,
      )}
      style={{
        background: icon.background,
        color: icon.color,
        borderRadius: icon.radius,
        padding: icon.padding,
      }}
    >
      <span
        className="flex size-full items-center justify-center overflow-hidden"
        style={{ borderRadius: icon.innerRadius ?? Math.max(0, (icon.radius ?? 12) - 4) }}
      >
        <DesktopIconGlyph
          className={isImageIcon ? 'size-full' : 'size-[72%]'}
          icon={icon}
          title={engine.name}
        />
      </span>
    </span>
  )
}
