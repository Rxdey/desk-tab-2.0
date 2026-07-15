const PROFILE_UPDATE_CHANNEL = 'desktab-profile-updates'

export type DesktopProfileUpdateMessage = {
  /** 消息类型。 */
  type: 'profile-updated'
  /** 新增快捷方式实际所在桌面；普通持久化不指定。 */
  panelId?: string
  /** 消息创建时间。 */
  sentAt: number
  /** 发送页面实例，用于忽略自身消息。 */
  sourceId: string
  /** 更新来源；清空需要其它页面直接重载设备状态。 */
  reason: 'persist' | 'quick-add' | 'clear'
}

type DesktopProfileFlushRequest = {
  type: 'flush-request'
  requestId: string
  sentAt: number
  sourceId: string
}

type DesktopProfileFlushComplete = {
  type: 'flush-complete'
  requestId: string
  sentAt: number
  sourceId: string
}

type DesktopProfileChannelMessage =
  | DesktopProfileUpdateMessage
  | DesktopProfileFlushRequest
  | DesktopProfileFlushComplete

const PROFILE_CHANNEL_SOURCE_ID =
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`

const canUseProfileChannel = () =>
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'

/** 通知同源的其它桌面页面重新读取桌面档案。 */
export const notifyDesktopProfileUpdated = (
  panelId?: string,
  reason: DesktopProfileUpdateMessage['reason'] = 'persist',
) => {
  if (!canUseProfileChannel()) return
  const channel = new BroadcastChannel(PROFILE_UPDATE_CHANNEL)
  channel.postMessage({
    type: 'profile-updated',
    panelId,
    sentAt: Date.now(),
    sourceId: PROFILE_CHANNEL_SOURCE_ID,
    reason,
  } satisfies DesktopProfileUpdateMessage)
  channel.close()
}

/** Popup 提交前请求所有已打开桌面先落盘，避免基于旧 Profile 添加。 */
export const requestDesktopProfileFlush = () => {
  if (!canUseProfileChannel()) return Promise.resolve()
  const requestId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`
  const channel = new BroadcastChannel(PROFILE_UPDATE_CHANNEL)

  return new Promise<void>((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      channel.close()
      resolve()
    }
    const timer = window.setTimeout(finish, 400)
    channel.postMessage({
      type: 'flush-request',
      requestId,
      sentAt: Date.now(),
      sourceId: PROFILE_CHANNEL_SOURCE_ID,
    } satisfies DesktopProfileFlushRequest)
  })
}

/** 订阅其它同源页面提交的桌面档案更新。 */
export const subscribeToDesktopProfileUpdates = (
  listener: (message: DesktopProfileUpdateMessage) => void,
  flushPendingProfile?: () => Promise<boolean>,
) => {
  if (!canUseProfileChannel()) {
    return () => undefined
  }

  const channel = new BroadcastChannel(PROFILE_UPDATE_CHANNEL)
  const handleMessage = (event: MessageEvent<unknown>) => {
    const message = event.data
    if (!message || typeof message !== 'object' || !('type' in message)) return
    const channelMessage = message as DesktopProfileChannelMessage
    if (channelMessage.sourceId === PROFILE_CHANNEL_SOURCE_ID) return

    if (channelMessage.type === 'flush-request') {
      void (flushPendingProfile?.() ?? Promise.resolve(true)).finally(() => {
        channel.postMessage({
          type: 'flush-complete',
          requestId: channelMessage.requestId,
          sentAt: Date.now(),
          sourceId: PROFILE_CHANNEL_SOURCE_ID,
        } satisfies DesktopProfileFlushComplete)
      })
      return
    }

    if (
      !message ||
      typeof message !== 'object' ||
      !('type' in message) ||
      message.type !== 'profile-updated' ||
      ('panelId' in message &&
        message.panelId !== undefined &&
        typeof message.panelId !== 'string')
    ) {
      return
    }
    listener(message as DesktopProfileUpdateMessage)
  }
  channel.addEventListener('message', handleMessage)
  return () => {
    channel.removeEventListener('message', handleMessage)
    channel.close()
  }
}
