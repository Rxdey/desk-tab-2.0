import type { ShortcutItem } from '@/types/desktop'
import { flushDesktopProfilePersistence } from '@/store/modules/desktop-profile.store'

export type ShortcutOpenTarget = 'current' | 'new-tab'

type ChromeTabsApi = {
  create: (createProperties: { url: string }) => Promise<unknown>
  update: (updateProperties: { url: string }) => Promise<unknown>
}

type ChromeExtensionApi = {
  tabs?: ChromeTabsApi
}

/** 获取扩展页面可用的 Chrome Tabs API。 */
const getChromeTabsApi = () => {
  if (window.location.protocol !== 'chrome-extension:') {
    return null
  }

  const chromeApi = (
    globalThis as typeof globalThis & { chrome?: ChromeExtensionApi }
  ).chrome
  return chromeApi?.tabs ?? null
}

/** 通过扩展 API 打开普通网页无法跳转的 Chrome 内部地址。 */
const openChromeInternalUrl = (
  href: string,
  target: ShortcutOpenTarget,
) => {
  const tabsApi = getChromeTabsApi()
  if (!tabsApi) {
    return false
  }

  const operation =
    target === 'new-tab'
      ? tabsApi.create({ url: href })
      : tabsApi.update({ url: href })
  void operation.catch((error: unknown) => {
    console.error('通过扩展打开 Chrome 内部地址失败', { href, error })
  })
  return true
}

/** 打开快捷方式，并统一处理目标窗口和无效地址。 */
export const openShortcut = (
  shortcut: ShortcutItem,
  target: ShortcutOpenTarget = 'current',
) => {
  try {
    const url = new URL(shortcut.href)
    const href = url.toString()
    if (target === 'new-tab' && url.protocol === 'chrome:' && openChromeInternalUrl(href, target)) {
      return true
    }

    if (target === 'new-tab') {
      window.open(href, '_blank', 'noopener,noreferrer')
    } else {
      void flushDesktopProfilePersistence().then((success) => {
        if (!success) {
          console.error('桌面数据尚未保存，已取消当前页导航', href)
          return
        }
        if (url.protocol === 'chrome:' && openChromeInternalUrl(href, target)) return
        window.location.assign(href)
      })
    }
    return true
  } catch (error) {
    console.error('打开快捷方式失败，地址无效', {
      shortcutId: shortcut.id,
      error,
    })
    return false
  }
}
