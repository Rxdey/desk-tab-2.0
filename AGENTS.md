# 前端开发约定

## 技术栈

- 包管理器：pnpm
- 前端：Vite + React + TypeScript
- 状态管理：Zustand
- 本地数据：Dexie / IndexedDB
- 样式：Tailwind CSS 4 + shadcn/ui 约定
- 动画：Framer Motion

## 目录归位

- 页面入口放 `src/pages`，页面只做业务组合。
- 全局通用组件放 `src/components`，shadcn 组件放 `src/components/ui`。
- 桌面网格、拖拽、排挤算法放 `src/lib/desktop-core`，保持纯 TS，不依赖 React。
- IndexedDB 细节放 `src/data/local`，统一数据访问放 `src/data/repositories`。
- Zustand store 放 `src/store/modules`，复杂流程抽到 service/lib。
- 类型放 `src/types` 或靠近业务模块，常量放 `src/constants`。
