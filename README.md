# dsh-sidebar-close-all

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](https://github.com/the-shop/mitnc/blob/main/LICENSE)

**Close all pages and fold sidebar** — a tiny UI plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) Web.

One click closes every page open in the right sidebar of the session on screen, then folds (collapses) the right sidebar. Nothing else changes.

[English](#what-it-does) · [中文说明](#中文说明)

![Before: a right sidebar crowded with previews. After: one click closes them all and folds the sidebar.](assets/screenshots/before-after.png)

<sub>Illustration of the action's before and after — not an exact screenshot of the DSH interface.</sub>

## Open Source and Knowledge Freedom

In the name of humanity's open-source spirit and the freedom of knowledge, I refuse to use any Anthropic products. I firmly oppose its monopoly on knowledge and its suppression of open source. I firmly support the spirit of open source and sharing.

## Why

Previewing files in the right sidebar is convenient, until a dozen previews, the Files tab and a terminal or two are all open there. Closing them one by one is tedious. This plugin adds one cleanup action to the places you already use.

It is intentionally narrow: this is the one thing I wanted from my own DSH setup. DSH already has workspace file search in the Files tab, so this plugin carries no search box, no settings and no backend.

## What it does

- **Closes every page open in the right sidebar of the session currently on screen.** That includes document previews, the Files tab, the guide, terminals, browser pages and any floating panel — the action uses the sidebar's complete inventory, not just file previews.
- **Then folds the right sidebar** if it is still expanded. If closing the last page already collapsed it, it does not toggle a second time. An already folded sidebar is never expanded.
- **Leaves every other session untouched.** Only the on-screen session's sidebar pages are in scope.
- **Handles edge cases quietly.** If one page's close handler throws, the remaining pages are still closed and the sidebar is still folded; the failed page is kept, with a console warning. With no on-screen session, or if the sidebar service is unavailable, it does nothing. If DSH refuses to close a guide because it is the only docked page, that guide is kept and the sidebar is folded anyway.

It does not touch the main conversation area, dialogs, menus, your data or any other session. It does not open a replacement page, switch sessions, or write to browser storage.

## Where to find it

The same action is available from three places, so it is always within reach while the sidebar is expanded:

1. **Every document preview header** — an icon button showing an X with a right-pointing chevron, next to the preview's own controls.
2. **The Files tab header** — the same icon button, so you can tidy up when the sidebar only shows the file tree.
3. **Every tab's `…` menu** — a row labelled **Close all pages and fold sidebar**.

The interface follows DSH's language setting: English and 简体中文 are included. The plugin's Plugins-page description is also localized.

## Requirements

- DSH **Web**, version **0.3.0-rc.3** or a later 0.3.x release (`engines.dsh: ^0.3.0-rc.3`). It has been built and tested against `0.3.0-rc.3`; earlier versions are not supported.
- No runtime dependencies of its own. It uses React, supplied by DSH, and the public `sidebarRight` service the browser already exposes.

## Install

From GitHub (recommended while the package is not on npm):

```sh
dsh plugin --profile web add github:physicsuniverse/dsh-sidebar-close-all
```

Or clone the repository and link the local checkout:

```sh
git clone https://github.com/physicsuniverse/dsh-sidebar-close-all.git
dsh plugin --profile web add link:"$PWD/dsh-sidebar-close-all"
```

Let DSH pick up the new bundle. If the buttons do not appear right away, refresh the Web page; if the Plugins page asks for a restart, restart the `dsh web` process.

Prefer the Plugins page? Add/install the plugin there using its GitHub address or the cloned directory. Once enabled it appears in the Plugins list with its icon; disable it with the same toggle. The plugin is installed per profile (`web` in the commands above).

> **Not on npm yet.** The package is prepared for npm, but the install command above uses GitHub so it works today. If an npm release is published later, `dsh plugin --profile web add dsh-sidebar-close-all` will be the alternative.

## How to use it

1. Open a few files, terminals or other pages in the right sidebar while DSH is expanded.
2. Click the X-and-chevron button in a preview or Files header, or choose **Close all pages and fold sidebar** from any tab's `…` menu.
3. All right-sidebar pages of the current session close and the sidebar folds away. Re-open the sidebar whenever you need it again.

The action only appears while the sidebar is expanded. The sidebar's built-in expand/collapse toggle is separate and remains the way to open it.

## Privacy and side effects

- **No network access.** There is no host route, no `fetch`, no telemetry, no update check and no external asset.
- **No storage.** Nothing is written to cookies, localStorage, sessionStorage or DSH settings.
- **No configuration.** One action, three entry points, zero options.
- **No host-side code.** The Host entry is a passive bundle carrier required by DSH to load the Web client; all behaviour is in `client.js` in the browser.

The complete runtime source is two small files in this repository: [`client.js`](client.js) and [`index.js`](index.js).

## Compatibility and scope

The plugin uses DSH's public `sidebarRight` service (`mounted`, `openTabs`, `close`, `isExpanded`, `toggleExpanded`) and registers into three extension slots provided by the built-in sidebar packages: `sidebar.right.tab.document.actions`, `sidebar.right.tab.files.actions` and `sidebar.right.tab.menu.item`. It does not require DSH's private UI primitives or copy any internal component.

Those contracts are stable enough for the tested DSH `0.3.0-rc.3`, but DSH is moving quickly. If a later DSH release changes them, the plugin may need an update; the declared range is `^0.3.0-rc.3`. Please open an issue with your DSH version and a screenshot if something stops matching.

**Scope limits:** closing is done by calling DSH's own `close(tabId)` for each page, in inventory order. Pages are not force-destroyed: if the host's close handler throws, DSH's rule to keep that page applies and a warning is logged in the browser console. The action closes right-sidebar pages only; it does not close modals, dialogs, editors or anything in the central conversation area. As noted above, a sole docked guide is the one page DSH will not let the plugin close — the sidebar still folds.

## Development

Requires Node.js 22 or newer.

```sh
npm install
npm test
npm pack --dry-run
```

`npm test` runs [`tests/client-harness.mjs`](tests/client-harness.mjs): it loads `client.js` through a mocked `window.__ModuleLoader__`, activates it against a fake client context and renders the slot components with real React (server rendering). It then drives the action against an in-memory model of the sidebar's observable behaviour.

The 20 checks cover:

- declared injections and the passive Host entry;
- the three slot registrations, their order and localized labels;
- the header button's accessible name, native title and icon, with no host-primitive import;
- closing any kind of page in the on-screen session, docked or floating;
- other sessions remaining untouched;
- folding once, not toggling again after an auto-collapse, and never expanding an already folded sidebar;
- a refused sole guide, a single failing close handler, duplicate inventory rows;
- no session, missing service, empty or unreadable inventory;
- the Files header button and the tab-menu row (menu dismissal first, tolerance of a missing dismiss);
- package metadata, locales, icon and bundle patch.

This is a logic and contract test using an in-memory model — not a browser end-to-end test, and not a guarantee about future DSH versions. It needs no DSH installation, only the devDependencies from `npm install`.

### Project layout

| Path | Purpose |
| --- | --- |
| `client.js` | All behaviour: the close-all-and-fold action, three contributions, styles and zh/en strings |
| `index.js` | Passive Host carrier (`inject = []`, empty `apply`) so DSH adds the Web client row |
| `cordis.patch.yml` | Bundle patch that inserts this package's row |
| `locale/en.json`, `locale/zh.json` | Title and description shown on the Plugins page |
| `icon.svg` | Plugin icon (an X and a folding chevron inside a sidebar frame) |
| `assets/icon.png` | Square raster icon for storefront listings |
| `assets/screenshots/` | Storefront image (and its editable SVG source) |
| `tests/client-harness.mjs` | The logic/contract tests described above |

## License

[MITNC-1.0](LICENSE) — the [MIT + NO CLAUDE License](https://github.com/the-shop/mitnc).

It grants MIT-style permissions to everyone except Anthropic, PBC and its affiliates. This is a source-available license, not an OSI-approved open-source or FSF free-software license. The full terms are in [LICENSE](LICENSE).

---

## 中文说明

**关闭全部页面并收起侧栏** —— 一个给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）Web 用的小插件。

一键关闭**当前屏幕上会话**右侧栏里所有打开的页面，然后**收起（折叠）右侧栏**。其他什么都不动。

### 为什么做

在右侧栏里预览文件很方便，但不知不觉就会打开一打预览、Files 页，再加一两个终端，逐个关闭很累。这个插件只做一件事：在你已经在用的入口里加一个「一键清理」动作。

它刻意保持窄小：这就是我自己日常用 DSH 时最想要的那个功能。DSH 的 Files 页已经自带工作区文件检索，所以这里没有搜索框、没有设置、没有后端。

### 它会做什么

- **关闭当前屏幕上会话右侧栏里的每一个打开页面**：文档预览、Files 页、引导页、终端、浏览器页、浮动面板都算——动作使用的是右侧栏的完整清单，不只限于文件预览。
- **然后收起右侧栏**（如果它仍处于展开状态）。如果关掉最后一页时宿主已经把侧栏自动收起，不会再切换一次；本来就收起的侧栏绝不会被展开。
- **不碰其他会话**：只处理当前屏幕上的会话。
- **边界情况安静处理**：某页的关闭清理抛错时，其余页面仍会关闭、侧栏仍会收起，抛错的那一页按宿主规则保留并在浏览器控制台警告；没有挂载会话或服务不可用时就什么也不做；若 DSH 因「唯一停靠的引导页」规则不肯关闭引导页，该页保留，侧栏照样收起。

它不会碰主对话区、对话框、菜单、你的数据或其他会话，也不会另开页面顶替、不会切换会话、不会写浏览器存储。

### 入口

侧栏展开时，同一个动作有三个入口：

1. **每个文档预览的头部**：一个 X 加右向折叠箭头的图标按钮，排在预览头部自己的控件之间。
2. **Files 页头部**：同一个图标按钮，侧栏只剩文件树时也能一键整理。
3. **每个标签页的「…」菜单**：一行「**关闭全部页面并收起侧栏**」。

界面跟随 DSH 的语言设置，内置英文和简体中文；Plugins 页上的插件标题与说明也已本地化。

### 安装

要求 DSH **Web 0.3.0-rc.3** 或之后的 0.3.x（`engines.dsh: ^0.3.0-rc.3`），仅针对 `0.3.0-rc.3` 开发和验证，不支持更早版本。插件自身没有运行时依赖，只用 DSH 提供的 React 和浏览器已公开的 `sidebarRight` 服务。

从 GitHub 安装（目前尚未发布到 npm）：

```sh
dsh plugin --profile web add github:physicsuniverse/dsh-sidebar-close-all
```

也可以克隆后链接本地目录：

```sh
git clone https://github.com/physicsuniverse/dsh-sidebar-close-all.git
dsh plugin --profile web add link:"$PWD/dsh-sidebar-close-all"
```

装好后等 DSH 装载新的 bundle；按钮没出现就刷新一下网页，若 Plugins 页提示需要重启则重启 `dsh web`。也可以直接在 Plugins 页用 GitHub 地址或本地目录安装、以及用同一个开关停用。`web` 是上面命令使用的 profile 名。

> 目前**还没有发布到 npm**。包里已经做好 npm 发布的准备；如果以后发布，也可以用 `dsh plugin --profile web add dsh-sidebar-close-all`。

### 怎么用

在右侧栏打开任意几个预览、终端或其他页面（侧栏处于展开状态），点预览或 Files 头部的 X 加折叠箭头图标，或者在任意标签页的「…」菜单里点「关闭全部页面并收起侧栏」。当前会话的右侧栏页面会全部关闭，侧栏收起；需要时再正常展开。按钮只在侧栏展开时可见，展开／收起侧栏仍用 DSH 自带的开关。

### 隐私与副作用

- **不联网**：没有主机路由、没有 `fetch`、没有遥测、没有更新检查、没有外部资源。
- **不存储**：不写 cookie、localStorage、sessionStorage 或 DSH 设置。
- **无配置**：一个动作、三个入口、零选项。
- **无主机端逻辑**：Host 入口只是 DSH 装载 Web 客户端所需的被动载体，所有行为都在浏览器侧的 `client.js` 里；完整运行时源码只有 `client.js` 与 `index.js` 两个小文件。

### 兼容性与边界

插件只使用 DSH 的公开 `sidebarRight` 服务（`mounted`、`openTabs`、`close`、`isExpanded`、`toggleExpanded`），并注册到内置侧栏包提供的三个扩展槽：`sidebar.right.tab.document.actions`、`sidebar.right.tab.files.actions`、`sidebar.right.tab.menu.item`。它不依赖 DSH 的私有 UI 组件库，也没有复制任何内部组件。

这些约定在已验证的 `0.3.0-rc.3` 上工作，但 DSH 迭代很快。以后版本若改动它们，插件可能需要更新（声明的兼容范围是 `^0.3.0-rc.3`）；遇到不对的地方请带 DSH 版本和截图提 issue。

**边界：** 关闭是逐页调用 DSH 自己的 `close(tabId)`，不会强拆；如果某一页的关闭清理抛错，按宿主规则保留该页并在控制台警告。只关右侧栏页面，不关弹窗、对话框、编辑器或中央对话区。唯一停靠的引导页是宿主不让关的那一页——它会被保留，但侧栏仍会收起。侧栏处于收起状态时看不到入口按钮，这是正常的。

### 开发与测试

需要 Node.js 22 或更新版本：

```sh
npm install
npm test
npm pack --dry-run
```

`npm test` 运行 `tests/client-harness.mjs`：通过 mock 的 `window.__ModuleLoader__` 装载 `client.js`，用假的 client 上下文激活，并用真实 React 做服务端渲染来检查各插槽组件，再在内存的侧栏模型上驱动动作。现有 20 条检查，覆盖注入声明与被动 Host 入口、三个插槽的注册顺序与本地化标签、按钮可访问名称／原生 title／图标且不引入宿主私有组件、当前会话任意类型（含浮动）页面关闭、不影响其他会话、只折叠一次、已收起不展开、唯一引导页、单个关闭抛错、无会话、服务缺失、清单为空或读取失败、Files 头部按钮、标签菜单先 dismiss 再执行、以及包元数据／文案／图标／patch。

这是基于内存模型的逻辑与契约测试，不是浏览器端到端测试，也不保证未来 DSH 版本；它不需要安装 DSH，只用 `npm install` 装好的 devDependencies。

### 许可

[MITNC-1.0](LICENSE) —— [MIT + NO CLAUDE License](https://github.com/the-shop/mitnc)。

除 Anthropic, PBC 及其关联方外，它向所有人授予 MIT 式的使用、修改与分发许可。这是源码公开可用的许可证（source-available），不是 OSI 认可的开源许可证或 FSF 自由软件许可证。完整条款见 [LICENSE](LICENSE)。
