import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { normalizeWeatherSettings } from './settings'
import type { WeatherSettings, WeatherSnapshot } from './types'
import {
  getWeatherCacheKey,
  loadWeather,
  readWeatherCache,
  subscribeWeatherCache,
  WEATHER_CACHE_TTL_MS,
} from './weather-cache'

type WeatherDataState = {
  snapshot: WeatherSnapshot | null
  loading: boolean
  error: string
}

/** 读取共享天气缓存，并按两小时边界低频更新。 */
export const useWeather = (
  input: WeatherSettings,
  enabled: boolean,
) => {
  const settings = normalizeWeatherSettings(input)
  const cacheKey = getWeatherCacheKey(settings)
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const activeCacheKeyRef = useRef(cacheKey)
  const requestVersionRef = useRef(0)
  const [state, setState] = useState<WeatherDataState>(() => ({
    snapshot: cacheKey ? readWeatherCache(cacheKey) : null,
    loading: false,
    error: '',
  }))

  useEffect(() => {
    activeCacheKeyRef.current = cacheKey
    requestVersionRef.current += 1
    setState({
      snapshot: cacheKey ? readWeatherCache(cacheKey) : null,
      loading: false,
      error: '',
    })
    if (!cacheKey) return
    return subscribeWeatherCache(cacheKey, (snapshot) => {
      setState((current) => ({ ...current, snapshot, error: '' }))
    })
  }, [cacheKey])

  const update = useCallback(async (force: boolean) => {
    const requestSettings = settingsRef.current
    if (!requestSettings.location) return null
    const requestCacheKey = cacheKey
    const requestVersion = requestVersionRef.current + 1
    requestVersionRef.current = requestVersion
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const snapshot = await loadWeather(requestSettings, force)
      if (
        requestVersion !== requestVersionRef.current ||
        requestCacheKey !== activeCacheKeyRef.current
      ) {
        return null
      }
      setState({ snapshot, loading: false, error: '' })
      return snapshot
    } catch (error) {
      if (
        requestVersion !== requestVersionRef.current ||
        requestCacheKey !== activeCacheKeyRef.current
      ) {
        return null
      }
      const message = error instanceof Error ? error.message : '天气更新失败'
      setState((current) => ({ ...current, loading: false, error: message }))
      return null
    }
  }, [cacheKey])

  useEffect(() => () => {
    requestVersionRef.current += 1
  }, [])

  useEffect(() => {
    if (!enabled || !settings.location || !cacheKey) return
    void update(false)
  }, [cacheKey, enabled, update])

  useEffect(() => {
    if (!enabled || !cacheKey || !state.snapshot) return
    const remaining = Math.max(
      1_000,
      WEATHER_CACHE_TTL_MS - (Date.now() - state.snapshot.fetchedAt),
    )
    const timer = window.setTimeout(() => {
      void update(false)
    }, remaining)
    return () => window.clearTimeout(timer)
  }, [cacheKey, enabled, state.snapshot?.fetchedAt, update])

  return useMemo(() => ({
    ...state,
    refresh: () => update(true),
  }), [state, update])
}
