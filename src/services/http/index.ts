import axios, { AxiosError } from 'axios'

export type HttpErrorInfo = {
  /** 错误消息。 */
  message: string
  /** HTTP 状态码。 */
  status?: number
  /** 原始错误。 */
  cause: unknown
}

export const httpClient = axios.create({
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

/** 归一化 axios 错误，后续后端接口统一从这里拿错误信息。 */
export const normalizeHttpError = (error: unknown): HttpErrorInfo => {
  if (error instanceof AxiosError) {
    return {
      message: error.message || '网络请求失败',
      status: error.response?.status,
      cause: error,
    }
  }

  if (error instanceof Error) {
    return {
      message: error.message,
      cause: error,
    }
  }

  return {
    message: '未知网络错误',
    cause: error,
  }
}
