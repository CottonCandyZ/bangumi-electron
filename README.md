<p align='center'>
  <img width="120"  height="120" src="app/bangumi/build/icon.png">
</p>
<p align='center'>icon is from <a href='https://next.bgm.tv'>next.bgm.tv</a></p>

> [!NOTE]
> 这是一个仍处在早期开发阶段的应用~ 已开放 [beta release](https://github.com/CottonCandyZ/bangumi-electron/releases)

[![Anthropic Claude: Opted Out](https://img.shields.io/badge/Anthropic_Claude-Opted_Out-dc2626.svg)](CLAUDE.md)

本项目声明退出 Anthropic / Claude 的抓取、索引、训练和辅助开发；贡献者请勿将项目内容提交给这些服务。具体政策及 Claude Code 拦截配置见 [CLAUDE.md](CLAUDE.md)，现有 AGPL 许可继续适用。

## 这是什么？

这是一个 [bgm.tv](https://bgm.tv) 的桌面客户端，目标是做一个好看又好用的收藏整理工具，包括但不限于动画、游戏、电视剧、音乐、图书的进度管理。

它基于 Electron-vite 和 React。

它可能不仅仅是一个 bangumi 客户端，因为我后续可能会支持收藏 bangumi 以外的东西，比如你的 figures。

## PROGRESS

[MOVE TO ISSUE](https://github.com/CottonCandyZ/bangumi-electron/issues/5)

---

作为桌面客户端，我想要保证有以下特性：

- 快捷键
- 右键菜单
- 全局 command menu

### 所以说什么时候会有第一版

~~预估 24 年年底~~ ~~当然预估总是不准的~~ ~~估计要到 25 年年底了~~ 终于有空了，换用 codex 来推进~ beta 版已提供发布，部分页面尚未完成

## 如果可以帮助的话

非常欢迎，由于我也在摸索，如果你有任何的建议（无论是功能还是代码结构问题），可以到[讨论区](https://github.com/CottonCandyZ/bangumi-electron/discussions)讨论。

### 使用了哪些常见库

Framer Motion, React/TanStack Query, Jotai, shadcn/ui, Tailwind

## Preview

~~虽然截图都是 Mac 的，但是也是支持 Windows 的，其实大部分时间都是在 PC 上开发的~~ 已移除，建议直接下载，因为过时了

## Thanks

这个项目的存在离不开下面项目的帮助！

- [由 @cyz0729 开发的 Bangumi RN 客户端](https://github.com/czy0729/Bangumi)

- [Bangumi 自身的开源设施](https://github.com/bangumi)

- 一些组件设计和文件结构值得参考 [AFFiNE](https://github.com/toeverything/AFFiNE)

- Electron 部分的文件组织 [Follow](https://github.com/RSSNext/Follow)
