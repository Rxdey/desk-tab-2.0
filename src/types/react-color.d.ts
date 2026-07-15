declare module 'react-color' {
  import type { ComponentType } from 'react'

  export type ColorResult = {
    hex: string
    rgb: {
      r: number
      g: number
      b: number
      a?: number
    }
  }

  export const SketchPicker: ComponentType<{
    color?: string
    onChange?: (color: ColorResult) => void
  }>
}
