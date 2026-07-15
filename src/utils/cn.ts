import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** 合并 className，并处理 Tailwind 冲突类。 */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))
