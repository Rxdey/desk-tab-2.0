# DeskTab Frontend

DeskTab 是一个同时支持 Web 运行和 Chrome 新标签页扩展的桌面模拟系统。

## 技术栈

- Vite + React + TypeScript
- Zustand
- Tailwind CSS 4
- Framer Motion
- IndexedDB / Dexie 本地持久化
- 自研 AppModal、AppDrawer、右键菜单和 Pointer Events 拖拽系统

## 当前完成度

已完成的主要能力：

- 桌面分页、固定网格、跨桌面拖拽、交换与排挤。
- 文件夹创建、排序、拖入拖出与自动解散。
- 导航快捷方式新增、编辑、删除，以及图片裁剪和本地上传图标。
- 可配置本机后端服务地址；图标市场支持分页搜索，并将选中图标下载到 IndexedDB 后使用。
- 搜索框样式配置与搜索引擎管理。
- 图片、视频、网页壁纸，壁纸播放列表与本地资源管理。
- 多尺寸桌面快捷方式和可直接交互的大尺寸文件夹。
- 基于 IndexedDB 的 profile 与本地资源持久化。
- 本地备份与恢复：桌面数据包、壁纸包和完整备份，支持覆盖或追加合并。
- WebDAV 同步：独立桌面/壁纸通道、版本决策、冲突保护、强制拉取和强制上传。
- Chrome Manifest V3 新标签页扩展构建。

当前仍待完成：

- 备份格式的后续 schema migration。
- 后端壁纸库接入。
- 自动化测试与复杂交互的回归验证。

详细开发顺序见 [DeskTab 后续开发路线](./docs/product-roadmap.md)。

## 开发命令

```bash
pnpm install
pnpm dev
pnpm test
pnpm typecheck
pnpm build
pnpm build:extension
```

## Chrome 扩展

构建 Chrome 新标签页扩展：

```bash
pnpm build:extension
```

构建产物位于 `dist-extension`。本地安装步骤：

1. 打开 `chrome://extensions`。
2. 开启右上角“开发者模式”。
3. 点击“加载已解压的扩展程序”。
4. 选择本项目的 `frontend/dist-extension` 目录。
5. 新建标签页，确认 DeskTab 正常加载。

扩展和 `http://localhost:5173` 使用不同的浏览器存储空间。首次迁移时，请在 Web 版导出完整 `.zip` 备份，再在扩展中覆盖导入。

开发阶段应始终从同一个绝对路径加载 `dist-extension`，避免扩展 ID 和本地存储空间变化。删除扩展会同时删除其 IndexedDB 数据，重要数据应通过本地备份或 WebDAV 保存。

桌面主体不依赖后端；使用图标市场或 WebDAV 时，需要单独启动 DeskTab 后端服务。

## 项目约定

- 拖拽主链路不使用 dnd-kit，采用自研 Pointer Events。
- 操作型 UI 必须跟随主题 token，不硬编码固定黑底或白底。
- 不使用 shadcn Dialog/Drawer 作为核心弹窗和抽屉。
- 修改后默认只执行 `pnpm typecheck`，不主动跑 lint。
