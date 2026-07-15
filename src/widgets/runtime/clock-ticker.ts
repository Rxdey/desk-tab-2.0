import { useCallback, useSyncExternalStore } from 'react'

type ClockCadence = 'second' | 'minute'
type ClockSubscriber = {
  callback: () => void
  cadence: ClockCadence
}

const subscribers = new Set<ClockSubscriber>()
let currentTimestamp = Date.now()
let timerId: ReturnType<typeof setTimeout> | null = null

const getMinuteKey = (timestamp: number) => Math.floor(timestamp / 60_000)

const scheduleNextTick = () => {
  if (timerId) clearTimeout(timerId)
  timerId = null
  if (subscribers.size === 0) return

  const hasSecondSubscriber = Array.from(subscribers).some(
    (subscriber) => subscriber.cadence === 'second',
  )
  const interval = hasSecondSubscriber ? 1_000 : 60_000
  const now = Date.now()
  const delay = interval - (now % interval) + 8
  timerId = setTimeout(() => {
    const previousTimestamp = currentTimestamp
    currentTimestamp = Date.now()
    const minuteChanged =
      getMinuteKey(previousTimestamp) !== getMinuteKey(currentTimestamp)
    subscribers.forEach((subscriber) => {
      if (subscriber.cadence === 'second' || minuteChanged) subscriber.callback()
    })
    scheduleNextTick()
  }, delay)
}

const subscribeClock = (callback: () => void, cadence: ClockCadence) => {
  const subscriber = { callback, cadence }
  subscribers.add(subscriber)
  currentTimestamp = Date.now()
  scheduleNextTick()
  return () => {
    subscribers.delete(subscriber)
    scheduleNextTick()
  }
}

const getClockSnapshot = () => currentTimestamp

/** 订阅共享时钟；非活动桌面不注册定时更新。 */
export const useClockNow = (active: boolean, showSeconds: boolean) => {
  const subscribe = useCallback(
    (callback: () => void) =>
      active ? subscribeClock(callback, showSeconds ? 'second' : 'minute') : () => undefined,
    [active, showSeconds],
  )
  const timestamp = useSyncExternalStore(
    subscribe,
    getClockSnapshot,
    getClockSnapshot,
  )
  return new Date(timestamp)
}
