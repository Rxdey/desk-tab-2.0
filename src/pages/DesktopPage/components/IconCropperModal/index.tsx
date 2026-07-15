import { useEffect, useState } from 'react'

import ColorSwatchPicker from '@/components/ColorSwatchPicker'
import { AppModal } from '@/components/common/AppModal'
import { Button } from '@/components/ui/button'

const CROPPER_TEMPLATE = `
<cropper-canvas background>
  <cropper-image rotatable scalable translatable></cropper-image>
  <cropper-shade hidden></cropper-shade>
  <cropper-handle action="select" plain></cropper-handle>
  <cropper-selection initial-coverage="0.5" initial-aspect-ratio="1" aspect-ratio="1">
    <cropper-grid role="grid" covered></cropper-grid>
    <cropper-crosshair centered></cropper-crosshair>
    <cropper-handle action="move" theme-color="rgba(255, 255, 255, 0)"></cropper-handle>
  </cropper-selection>
</cropper-canvas>
`.trim()

type IconCropperConfirmPayload = {
  /** 裁剪后的 PNG Blob。 */
  blob: Blob
  /** 裁剪时使用的背景色。 */
  bgColor: string
}

type IconCropperModalProps = {
  /** 是否打开裁剪弹窗。 */
  open: boolean
  /** 待裁剪图片地址。 */
  src: string | null
  /** 背景色。 */
  background: string
  /** 背景色变化。 */
  onBackgroundChange: (value: string) => void
  /** 取消裁剪。 */
  onCancel: () => void
  /** 完成裁剪。 */
  onConfirm: (payload: IconCropperConfirmPayload) => void
}

type CropperImageElement = HTMLElement & {
  $center?: (size?: 'contain' | 'cover') => void
  $ready?: () => Promise<HTMLImageElement>
  $resetTransform?: () => void
  $rotate?: (deg: string | number) => void
  $zoom?: (delta: number) => void
}

type CropperSelectionElement = HTMLElement & {
  $change?: (
    x: number,
    y: number,
    width?: number,
    height?: number,
    aspectRatio?: number,
    force?: boolean,
  ) => void
  $reset?: () => void
  $toCanvas?: (options?: {
    width?: number
    height?: number
    beforeDraw?: (
      context: CanvasRenderingContext2D,
      canvas: HTMLCanvasElement,
    ) => void
  }) => Promise<HTMLCanvasElement>
}

type CropperInstance = {
  destroy: () => void
  getCropperCanvas: () => HTMLElement | null
  getCropperImage: () => CropperImageElement | null
  getCropperSelection: () => CropperSelectionElement | null
}

type CropperConstructor = new (
  element: HTMLImageElement,
  options: {
    container: HTMLElement
    template: string
  },
) => CropperInstance

const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve())
  })

const applyCropperCanvasBackground = (
  cropper: CropperInstance | null,
  color: string,
) => {
  const cropperCanvas = cropper?.getCropperCanvas()
  if (!cropperCanvas) return

  if (color === 'transparent') {
    cropperCanvas.style.backgroundColor = '#fff'
    cropperCanvas.style.backgroundSize = '20px 20px'
    cropperCanvas.style.backgroundPosition = '0 0, 10px 10px'
    cropperCanvas.style.backgroundImage =
      'linear-gradient(45deg, #eee 25%, transparent 0, transparent 75%, #eee 0, #eee), linear-gradient(45deg, #eee 25%, #fff 0, #fff 75%, #eee 0, #eee)'
    return
  }

  cropperCanvas.style.backgroundImage = 'none'
  cropperCanvas.style.backgroundSize = ''
  cropperCanvas.style.backgroundPosition = ''
  cropperCanvas.style.backgroundColor = color
}

const waitContainerSettled = async (
  element: HTMLElement,
  isDisposed: () => boolean,
) => {
  let stableFrames = 0
  let previousWidth = 0
  let previousHeight = 0

  for (let index = 0; index < 90 && !isDisposed(); index += 1) {
    const rect = element.getBoundingClientRect()
    const hasSize = rect.width > 8 && rect.height > 8
    const stable =
      Math.abs(rect.width - previousWidth) < 0.5 &&
      Math.abs(rect.height - previousHeight) < 0.5

    if (hasSize && stable) {
      stableFrames += 1
      if (stableFrames >= 3) return true
    } else {
      stableFrames = 0
    }

    previousWidth = rect.width
    previousHeight = rect.height
    await nextFrame()
  }

  return false
}

const fitSquareSelectionToCanvas = (cropper: CropperInstance) => {
  const canvas = cropper.getCropperCanvas()
  const selection = cropper.getCropperSelection()
  if (!canvas || !selection?.$change) return

  const rect = canvas.getBoundingClientRect()
  if (!rect.width || !rect.height) return

  const targetSize = Math.min(rect.width, rect.height)
  const x = (rect.width - targetSize) / 2
  const y = (rect.height - targetSize) / 2
  selection.$change(x, y, targetSize, targetSize, 1, true)
}

const stabilizeCropperViewport = async (
  cropper: CropperInstance,
  isDisposed: () => boolean,
) => {
  let stableFrames = 0
  let previousWidth = 0
  let previousHeight = 0

  for (let index = 0; index < 90 && !isDisposed(); index += 1) {
    const canvas = cropper.getCropperCanvas()
    const image = cropper.getCropperImage()

    if (canvas && image) {
      image.$center?.('contain')
      fitSquareSelectionToCanvas(cropper)

      const rect = canvas.getBoundingClientRect()
      const stable =
        Math.abs(rect.width - previousWidth) < 0.5 &&
        Math.abs(rect.height - previousHeight) < 0.5

      if (rect.width > 8 && rect.height > 8 && stable) {
        stableFrames += 1
        if (stableFrames >= 3) return
      } else {
        stableFrames = 0
      }

      previousWidth = rect.width
      previousHeight = rect.height
    }

    await nextFrame()
  }
}

/** 图标裁剪弹窗，固定输出 128x128 PNG。 */
export const IconCropperModal = ({
  open,
  src,
  background,
  onBackgroundChange,
  onCancel,
  onConfirm,
}: IconCropperModalProps) => {
  const [cropper, setCropper] = useState<CropperInstance | null>(null)
  const [hostElement, setHostElement] = useState<HTMLDivElement | null>(null)
  const [loading, setLoading] = useState(false)
  const [initializing, setInitializing] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !src || !hostElement) return
    if (typeof window === 'undefined') return

    let disposed = false
    let instance: CropperInstance | null = null

    const init = async () => {
      setError('')
      setInitializing(true)

      try {
        const ready = await waitContainerSettled(hostElement, () => disposed)
        if (!ready || disposed) return

        const mod = await import('cropperjs')
        if (disposed) return

        const sourceImage = await new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image()
          image.decoding = 'async'
          image.referrerPolicy = 'no-referrer'
          image.onload = () => resolve(image)
          image.onerror = () => reject(new Error('image-load-failed'))
          image.src = src
        })
        if (disposed) return

        hostElement.innerHTML = ''
        const CropperCtor = mod.default as unknown as CropperConstructor
        const nextCropper = new CropperCtor(sourceImage, {
          container: hostElement,
          template: CROPPER_TEMPLATE,
        })

        instance = nextCropper
        setCropper(nextCropper)

        const cropperCanvas = nextCropper.getCropperCanvas()
        if (cropperCanvas) {
          cropperCanvas.style.display = 'block'
          cropperCanvas.style.width = '100%'
          cropperCanvas.style.height = '100%'
        }

        applyCropperCanvasBackground(nextCropper, background)

        const cropperImage = nextCropper.getCropperImage()
        if (cropperImage?.$ready) {
          const readyImage = await cropperImage.$ready()
          if (disposed) return
          cropperImage.style.width = `${readyImage.naturalWidth}px`
          cropperImage.style.height = `${readyImage.naturalHeight}px`
        }

        await stabilizeCropperViewport(nextCropper, () => disposed)
      } catch (currentError) {
        console.error('裁剪组件初始化失败', currentError)
        setError('裁剪组件初始化失败')
      } finally {
        if (!disposed) setInitializing(false)
      }
    }

    void init()

    return () => {
      disposed = true
      setInitializing(false)
      instance?.destroy()
      setCropper(null)
      hostElement.innerHTML = ''
    }
  }, [hostElement, open, src])

  useEffect(() => {
    applyCropperCanvasBackground(cropper, background)
  }, [background, cropper])

  const handleRotate = (degree: number) => {
    cropper?.getCropperImage()?.$rotate?.(`${degree}deg`)
  }

  const handleZoom = (delta: number) => {
    cropper?.getCropperImage()?.$zoom?.(delta)
  }

  const handleReset = () => {
    const image = cropper?.getCropperImage()
    const selection = cropper?.getCropperSelection()
    image?.$resetTransform?.()
    selection?.$reset?.()
    image?.$center?.('contain')

    if (cropper) {
      requestAnimationFrame(() => fitSquareSelectionToCanvas(cropper))
    }
  }

  const handleConfirm = async () => {
    const selection = cropper?.getCropperSelection()
    if (!selection?.$toCanvas) {
      setError('裁剪区域未就绪')
      return
    }

    setLoading(true)
    setError('')

    try {
      const canvas = await selection.$toCanvas({
        width: 128,
        height: 128,
        beforeDraw: (context, currentCanvas) => {
          if (background === 'transparent') return
          context.save()
          context.fillStyle = background
          context.fillRect(0, 0, currentCanvas.width, currentCanvas.height)
          context.restore()
        },
      })

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((nextBlob) => resolve(nextBlob), 'image/png')
      })

      if (!blob) {
        setError('裁剪失败，请重试')
        return
      }

      onConfirm({ blob, bgColor: background })
    } catch (currentError) {
      console.error('裁剪失败', currentError)
      setError('裁剪失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AppModal
      className="w-[min(92vw,420px)] rounded-3xl"
      clickMaskToClose={!loading && !initializing}
      maskClassName="z-[90]"
      onClose={onCancel}
      open={open}
      title="图标裁剪"
    >
      <div className="grid gap-4">
        <div
          className="mx-auto size-72 overflow-hidden rounded-xl border border-border bg-background shadow-sm"
          onWheel={(event) => {
            event.preventDefault()
            handleZoom(event.deltaY > 0 ? -0.05 : 0.05)
          }}
        >
          <div className="size-full overflow-hidden">
            <div
              className="relative size-full"
              ref={setHostElement}
            />
          </div>
        </div>

        <div className="flex items-center justify-center gap-2">
          <Button
            disabled={loading || initializing}
            onClick={() => handleRotate(-90)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <span className="i-lucide-rotate-ccw text-base" />
          </Button>
          <Button
            disabled={loading || initializing}
            onClick={() => handleRotate(90)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <span className="i-lucide-rotate-cw text-base" />
          </Button>
          <Button
            disabled={loading || initializing}
            onClick={handleReset}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <span className="i-lucide-refresh-ccw text-base" />
          </Button>
        </div>

        <ColorSwatchPicker
          className="justify-center"
          onChange={onBackgroundChange}
          value={background}
        />

        {error ? <div className="text-center text-sm text-destructive">{error}</div> : null}

        <Button
          disabled={loading || initializing}
          onClick={handleConfirm}
          type="button"
        >
          {loading ? '处理中...' : '完成'}
        </Button>
      </div>
    </AppModal>
  )
}

export type { IconCropperConfirmPayload }
