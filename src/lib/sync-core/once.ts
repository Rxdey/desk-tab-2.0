/** 创建异步一次性门闩，React StrictMode 重复 effect 会复用同一任务。 */
export const createAsyncOnceGate = <T>() => {
  let promise: Promise<T> | null = null
  return (task: () => Promise<T>) => {
    promise ??= task()
    return promise
  }
}
