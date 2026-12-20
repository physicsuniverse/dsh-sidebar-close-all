/**
 * Browser half of dsh-sidebar-close-all.
 *
 * A small DeepSeek Harness Web plugin that adds one action to the right
 * sidebar:
 *
 *   close every page open in the right sidebar of the on-screen session,
 *   then fold (collapse) the right sidebar.
 *
 * It contributes:
 * - a "close all pages and fold sidebar" icon button on every document
 *   preview header (the `sidebar.right.tab.document.actions` seat);
 * - the same button on the Files tab header (`sidebar.right.tab.files.actions`),
 *   so a sidebar that only shows the Files tree can be tidied from there;
 * - the same action as a row in every tab's "…" actions menu
 *   (`sidebar.right.tab.menu.item`).
 *
 * There is no search page, no search box and no Host request. DeepSeek
 * Harness already ships workspace file search in the Files tab.
 *
 * Everything the action touches is public SidebarRight API:
 *   sidebarRight.mounted.getSnapshot()   → SessionId of the on-screen surface
 *   sidebarRight.openTabs.getSnapshot()  → metadata of every open occurrence
 *                                          (docked and floating, every Session)
 *   sidebarRight.close(tabId)            → closes one tab of that Session
 *   sidebarRight.isExpanded()            → whether the column is showing
 *   sidebarRight.toggleExpanded()        → collapses the column
 */
window.__ModuleLoader__.load({
  id: 'dsh-sidebar-close-all',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** This package's copy namespace. */
    const NS = 'sidebarCloseAll';

    const zh = {
      'meta.title': '关闭全部页面并收起侧栏',
      'meta.description': '一键关闭右侧栏当前会话打开的全部页面，并收起右侧栏。',
      'action.closeAll': '关闭全部页面并收起侧栏',
    };

    const en = {
      'meta.title': 'Close all pages and fold sidebar',
      'meta.description': 'Close every page open in the right Sidebar of the current Session and fold the sidebar, in one click.',
      'action.closeAll': 'Close all pages and fold sidebar',
    };

    /**
     * Only two control classes plus the style tag. Colours, radii and hover
     * states come from the host's `--dsw-*` tokens so the buttons match the
     * built-in header controls in both themes.
     */
    const CSS = `
      .dsca-iconbtn { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 6px; box-sizing: border-box; border: none; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: var(--dsw-alias-label-secondary); line-height: 1; cursor: pointer; }
      .dsca-iconbtn svg { width: 15px; height: 15px; }
      .dsca-iconbtn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .dsca-menu-item { display: block; width: 100%; padding: 6px 10px; border: none; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-primary); text-align: left; font: inherit; font-size: 12px; cursor: pointer; }
      .dsca-menu-item:hover { background: var(--dsw-alias-bg-layer-2); }
    `;

    /** Scoped styles, carried with each contribution so they arrive when it renders. */
    function StyleTag() {
      return h('style', { 'data-plugin': 'dsh-sidebar-close-all' }, CSS);
    }

    /**
     * The "close everything, then fold" glyph: an X (close all pages) followed
     * by a right-pointing chevron (fold the column toward the right edge).
     * Drawn on the host's 16-unit grid with its 1 px regular-stroke optical
     * weight; the chevron is slightly receded so the X stays primary.
     * @param props.size - pixel box, defaults to 16.
     */
    function CloseAllFoldIcon(props) {
      const size = (props && props.size) || 16;
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M2.1 3.9 8.3 10.1M8.3 3.9 2.1 10.1', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round' }),
        h('path', { d: 'M10.4 4.3 14.1 8l-3.7 3.7', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.62 }),
      );
    }

    /**
     * One header icon button: the host's 28 px tool seat, so the contribution
     * lands in the row at the same size and in the same voice as the built-in
     * controls. It carries its own label and uses the browser's native title
     * tooltip, so the plugin needs no runtime dependency beyond React.
     * @param props.label - tooltip and accessible name.
     * @param props.onClick - the action.
     * @param props.children - the glyph.
     */
    function IconTool(props) {
      const { label, onClick, children } = props;
      return h(
        'button',
        { type: 'button', className: 'dsca-iconbtn', 'aria-label': label, title: label, onClick },
        children,
      );
    }

    /** Read the current open-tab inventory, tolerating a service mid-teardown. */
    function openTabsSnapshot(sidebarRight) {
      try {
        const opened = sidebarRight && sidebarRight.openTabs && sidebarRight.openTabs.getSnapshot();
        return Array.isArray(opened) ? opened : [];
      } catch (error) {
        console.warn('[dsh-sidebar-close-all] could not read the open pages', error);
        return [];
      }
    }

    /**
     * Close every page open in the on-screen Session's right Sidebar, then
     * fold the Sidebar.
     *
     * Scope: only the on-screen (mounted) Session is touched. Other Sessions'
     * tabs are never closed from here, and no tab type is singled out: file
     * previews, the Files page, the guide, terminals, browser pages, floating
     * panels — every open occurrence of this Session goes. Each close is
     * attempted independently: a close handler that throws or a page that
     * refuses to close is skipped and reported, and the remaining pages are
     * still closed. The one page the host refuses to close as a docked tab —
     * the guide when it is the only docked page left — is handled by the fold
     * step, which collapses the column without it.
     *
     * Order matters: close pages first (the column may collapse by itself
     * when the last page goes), then collapse with `toggleExpanded()` only if
     * the column is still expanded. It never expands a collapsed Sidebar.
     *
     * @param sidebarRight - the injected ISidebarRight service.
     * @returns {{closed: number, folded: boolean, failed: number}} a summary
     *   for tests/diagnostics; `closed` counts close calls that returned
     *   without throwing, `folded` is true when this action collapsed the
     *   column, `failed` counts close handlers that threw.
     */
    function closeAllAndFold(sidebarRight) {
      const result = { closed: 0, folded: false, failed: 0 };
      if (!sidebarRight) return result;

      let sessionId;
      try {
        sessionId = sidebarRight.mounted.getSnapshot();
      } catch (error) {
        console.warn('[dsh-sidebar-close-all] could not read the on-screen Session', error);
        return result;
      }
      if (sessionId === undefined || sessionId === null) return result;

      const opened = openTabsSnapshot(sidebarRight);
      const seen = new Set();
      for (const tab of opened) {
        if (!tab || tab.sessionId !== sessionId) continue;
        if (tab.tabId === undefined || tab.tabId === null || seen.has(tab.tabId)) continue;
        seen.add(tab.tabId);
        try {
          sidebarRight.close(tab.tabId);
          result.closed += 1;
        } catch (error) {
          result.failed += 1;
          console.warn('[dsh-sidebar-close-all] could not close a page', error);
        }
      }

      try {
        if (sidebarRight.isExpanded()) {
          sidebarRight.toggleExpanded();
          result.folded = true;
        }
      } catch (error) {
        console.warn('[dsh-sidebar-close-all] could not fold the sidebar', error);
      }
      return result;
    }

    /** "Close all pages and fold sidebar" button contributed to a preview or Files header. */
    function CloseAllAction(props) {
      const { t, sidebarRight } = props;
      return h(
        React.Fragment,
        null,
        h(StyleTag, { key: 'style' }),
        h(IconTool, {
          key: 'button',
          label: t('action.closeAll'),
          onClick: () => {
            closeAllAndFold(sidebarRight);
          },
        }, h(CloseAllFoldIcon, { size: 15 })),
      );
    }

    /** "Close all pages and fold sidebar" row appended to a tab's actions menu. */
    function CloseAllMenuItem(props) {
      const { t, dismiss, sessionId, sidebarRight } = props;
      if (!sidebarRight || sessionId === undefined || sessionId === null) return null;
      return h(
        React.Fragment,
        null,
        h(StyleTag, { key: 'style' }),
        h(
          'button',
          {
            key: 'item',
            type: 'button',
            role: 'menuitem',
            className: 'dsca-menu-item',
            onClick: () => {
              if (typeof dismiss === 'function') dismiss();
              closeAllAndFold(sidebarRight);
            },
          },
          t('action.closeAll'),
        ),
      );
    }

    /** Required browser services: the slot registry, copy, and the right Sidebar face. */
    const inject = ['slots', 'locale', 'sidebarRight'];

    /**
     * Client plugin body: register copy and the three contributions that all
     * invoke the same action. Nothing is registered while inactive, and every
     * registration is owned by a ctx.effect so disabling the bundle removes it.
     * @param ctx - the client plugin context with inject services.
     */
    function apply(ctx) {
      const t = ctx.locale.bind(NS);
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'sidebar-close-all: dictionaries');

      ctx.effect(
        () =>
          ctx.slots.inject('sidebar.right.tab.document.actions', () =>
            ctx.slots.register(
              {
                name: 'sidebar.right.tab.document.actions',
                id: 'sidebar-close-all',
                order: -5,
                locale: NS,
                label: () => t('action.closeAll'),
                inject: () => ({ sidebarRight: ctx.sidebarRight }),
              },
              CloseAllAction,
            ),
          ),
        'sidebar-close-all: document header button',
      );

      ctx.effect(
        () =>
          ctx.slots.inject('sidebar.right.tab.files.actions', () =>
            ctx.slots.register(
              {
                name: 'sidebar.right.tab.files.actions',
                id: 'sidebar-close-all',
                order: 20,
                locale: NS,
                label: () => t('action.closeAll'),
                inject: () => ({ sidebarRight: ctx.sidebarRight }),
              },
              CloseAllAction,
            ),
          ),
        'sidebar-close-all: Files header button',
      );

      ctx.effect(
        () =>
          ctx.slots.inject('sidebar.right.tab.menu.item', () =>
            ctx.slots.register(
              {
                name: 'sidebar.right.tab.menu.item',
                id: 'sidebar-close-all',
                order: 20,
                locale: NS,
                label: () => t('action.closeAll'),
                inject: () => ({ sidebarRight: ctx.sidebarRight }),
              },
              CloseAllMenuItem,
            ),
          ),
        'sidebar-close-all: tab menu row',
      );
    }

    return { inject, apply };
  },
});
