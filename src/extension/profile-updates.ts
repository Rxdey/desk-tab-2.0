const PROFILE_UPDATE_CHANNEL = 'desktab-profile-updates'

export type DesktopProfileUpdateMessage = {
  /** 消息类型。 */
  type: 'profile-updated'
  /** 新增快捷方式实际所在桌面。 */
  panelId: string
  /** 消息创建时间。 */
  sentAt: number
}

const isExtensionEnvironment = () =>
  typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:'

/** 通知其它已打开的扩展页面重新读取桌面档案。 */
export const notifyDesktopProfileUpdated = (panelId: string) => {
  if (!isExtensionEnvironment() || typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(PROFILE_UPDATE_CHANNEL)
  channel.postMessage({
    type: 'profile-updated',
    panelId,
    sentAt: Date.now(),
  } satisfies DesktopProfileUpdateMessage)
  channel.close()
}

/** 订阅其它扩展页面提交的桌面档案更新。 */
export const subscribeToDesktopProfileUpdates = (
  listener: (message: DesktopProfileUpdateMessage) => void,
) => {
  if (!isExtensionEnvironment() || typeof BroadcastChannel === 'undefined') {
    return () => undefined
  }

  const channel = new BroadcastChannel(PROFILE_UPDATE_CHANNEL)
  const handleMessage = (event: MessageEvent<unknown>) => {
    const message = event.data
    if (
      !message ||
      typeof message !== 'object' ||
      !('type' in message) ||
      message.type !== 'profile-updated' ||
      !('panelId' in message) ||
      typeof message.panelId !== 'string'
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
