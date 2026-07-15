import { describe, expect, it, vi } from 'vitest'

import { createAsyncOnceGate } from './once'

describe('createAsyncOnceGate', () => {
  it('重复启动时只执行一次任务并共享结果', async () => {
    const task = vi.fn(async () => 'ok')
    const runOnce = createAsyncOnceGate<string>()
    const [first, second] = await Promise.all([runOnce(task), runOnce(task)])
    expect(first).toBe('ok')
    expect(second).toBe('ok')
    expect(task).toHaveBeenCalledTimes(1)
  })
})
