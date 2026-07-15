import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl'
import type { DesktopIconConfig } from '@/types/desktop'
import { cn } from '@/utils'

type DesktopIconGlyphProps = {
  /** 图标配置。 */
  icon: DesktopIconConfig
  /** 图标所属项目标题，用作文字兜底和图片 alt。 */
  title: string
  /** 额外类名。 */
  className?: string
}

const getTextGlyph = (icon: DesktopIconConfig, title: string) => {
  const text = icon.value?.trim() || title.trim()
  return text.slice(0, 3) || '?'
}

const getTextFontSize = (text: string) => {
  if (text.length <= 1) return 46
  if (text.length <= 2) return 36
  return 28
}

/** 图片类图标默认使用完整可用区域，避免上传图标被额外缩小。 */
export const isImageIconConfig = (icon: DesktopIconConfig) =>
  icon.source === 'upload' || icon.source === 'url' || icon.source === 'favicon'

/** SVG 文字图标，避免普通文本在小尺寸图标中出现字号和基线偏移问题。 */
export const DesktopIconGlyph = ({
  icon,
  title,
  className,
}: DesktopIconGlyphProps) => {
  const uploadUrl = useAssetObjectUrl(
    icon.source === 'upload' ? icon.localKey : undefined,
  )
  const imageUrl = icon.source === 'upload' ? uploadUrl : icon.value

  if (isImageIconConfig(icon)) {
    return imageUrl ? (
      <img
        alt={title}
        className={cn('size-full object-contain', className)}
        draggable={false}
        src={imageUrl}
      />
    ) : (
      <span aria-hidden="true" className={cn('size-full', className)} />
    )
  }

  if (icon.source === 'iconify' && icon.value) {
    return (
      <span
        aria-hidden="true"
        className={cn('size-[62%]', icon.value, className)}
      />
    )
  }

  const text = getTextGlyph(icon, title)

  return (
    <svg
      aria-hidden="true"
      className={cn('size-full', className)}
      focusable="false"
      viewBox="0 0 100 100"
    >
      <text
        dominantBaseline="middle"
        fill="currentColor"
        fontSize={getTextFontSize(text)}
        fontWeight="650"
        textAnchor="middle"
        transform="translate(0, 3)"
        x="50"
        y="50"
      >
        {text}
      </text>
    </svg>
  )
}
