import { describe, expect, it } from 'vitest'

import { stableStringify } from './stable-json'

describe('stableStringify', () => {
  it('忽略对象属性插入顺序', () => {
    expect(stableStringify({ b: 2, a: { d: 4, c: 3 } })).toBe(
      stableStringify({ a: { c: 3, d: 4 }, b: 2 }),
    )
  })

  it('保留数组顺序并按 JSON 规则处理 undefined', () => {
    expect(
      stableStringify({ values: [2, undefined, 1], ignored: undefined }),
    ).toBe('{"values":[2,null,1]}')
  })
})
