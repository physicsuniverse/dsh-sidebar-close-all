/**
 * Dependency-free browser-half test for dsh-sidebar-close-all.
 *
 * Loads `client.js` through a mocked `window.__ModuleLoader__`, activates it
 * against a fake Client ctx, and exercises the registered slot components and
 * the close-all-then-fold action against an in-memory SidebarRight model.
 *
 * React comes from the project's devDependencies; no browser, DOM, or bundler
 * is involved. This is a logic/contract test, not a substitute for clicking
 * the real button in a running DeepSeek Harness.
 *
 * Setup: npm install
 * Run with: node tests/client-harness.mjs
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

/** Collected PASS/FAIL bookkeeping. */
let passed = 0
let failed = 0

/** Run one assertion block, reporting PASS/FAIL and never throwing. */
async function test(label, fn) {
  try {
    await fn()
    passed += 1
    console.log(`PASS ${label}`)
  } catch (error) {
    failed += 1
    console.log(`FAIL ${label}: ${error?.message ?? String(error)}`)
  }
}

/** Capture the module the page would register. */
const loaded = []
globalThis.window = {
  __ModuleLoader__: {
    load(module) {
      loaded.push(module)
    }
  }
}

const clientSource = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
await import('../client.js')

assert.equal(loaded.length, 1, 'client.js registers exactly one module')
const moduleDefinition = loaded[0]
assert.equal(moduleDefinition.id, 'dsh-sidebar-close-all')

/** Resolve one browser module for the module factory; anything unlisted is a test failure. */
function moduleRequire(id) {
  if (id === 'react') return React
  throw new Error(`unexpected require(${JSON.stringify(id)})`)
}

const { inject, apply } = moduleDefinition.factory(moduleRequire)

/** Build a fake Client ctx that records registrations. */
function makeCtx() {
  const log = { locale: [], slots: [], effects: [] }
  const ctx = {
    locale: {
      register(ns, dicts) {
        log.locale.push({ ns, dicts })
        return () => {}
      },
      bind(ns) {
        return (key, values) => {
          const dicts = log.locale.find((entry) => entry.ns === ns)?.dicts
          let text = dicts?.en?.[key] ?? dicts?.zh?.[key] ?? key
          if (values !== undefined) {
            text = String(text).replace(/\{(\w+)\}/g, (match, name) => (name in values ? String(values[name]) : match))
          }
          return text
        }
      }
    },
    slots: {
      inject(name, callback) {
        const disposer = callback()
        log.effects.push(disposer)
        return disposer
      },
      register(options, component) {
        log.slots.push({ options, component })
        return () => {}
      }
    },
    // Deliberately no sidebarRightTabs: this plugin registers no search page.
    sidebarRight: undefined,
    effect(fn) {
      const disposer = fn()
      log.effects.push(disposer)
      return () => {}
    }
  }
  return { ctx, log }
}

const { ctx, log } = makeCtx()
assert.equal(log.slots.length, 0, 'no registration happens before apply')
apply(ctx)

/** One registered list component by slot name. */
function slotFor(name) {
  const registration = log.slots.find((entry) => entry.options.name === name)
  assert.ok(registration, `expected a registration for ${name}`)
  return registration
}

/**
 * The first button element inside a directly-called action component, through
 * any wrapper (IconTool, Fragments). Wrapper functions are expanded
 * one call at a time; this stays a shallow inspection rather than a render.
 */
function buttonOf(componentResult) {
  const queue = [componentResult]
  while (queue.length > 0) {
    const current = queue.shift()
    if (current === null || current === undefined || typeof current === 'boolean') continue
    if (typeof current === 'string') continue
    if (Array.isArray(current)) {
      queue.push(...current)
      continue
    }
    if (typeof current !== 'object') continue
    if (current.type === 'button') return current
    if (typeof current.type === 'function') {
      queue.push(current.type(current.props))
      continue
    }
    if (current.props && current.props.children !== undefined) {
      const children = Array.isArray(current.props.children) ? current.props.children : [current.props.children]
      queue.push(...children)
    }
  }
  assert.fail('action component renders one button')
}

/**
 * In-memory SidebarRight model with the real store's observable semantics for
 * the parts this action uses:
 * @param options.sessionId - on-screen Session (undefined/null = none mounted).
 * @param options.tabs - metadata rows, e.g. {sessionId, tabId, kind}.
 * @param options.expanded - whether the column starts expanded.
 * @param options.autoCollapse - closing this Session's last remaining tab collapses the column.
 * @param options.refuseSoleGuide - a guide that is the sole docked tab ignores close (real canCloseTab rule).
 * @param options.failures - tabIds whose close handler throws before committing.
 */
function sidebarModel(options = {}) {
  const {
    tabs = [], expanded = true, autoCollapse = false, refuseSoleGuide = false, failures = []
  } = options
  const state = {
    // An explicit `undefined` means no Session is mounted; a missing key defaults to 's1'.
    sessionId: Object.hasOwn(options, 'sessionId') ? options.sessionId : 's1',
    tabs: tabs.map((tab) => ({ ...tab })),
    expanded,
    calls: [],
    toggleCalls: 0
  }
  const sidebarRight = {
    openTabs: { getSnapshot: () => state.tabs.slice() },
    mounted: { getSnapshot: () => state.sessionId },
    isExpanded: () => state.expanded,
    close(tabId) {
      state.calls.push(['close', tabId])
      if (failures.includes(tabId)) throw new Error(`cleanup failed: ${tabId}`)
      const tab = state.tabs.find((candidate) => candidate.sessionId === state.sessionId && candidate.tabId === tabId)
      if (tab === undefined) return
      if (refuseSoleGuide && tab.kind === 'guide') {
        const mine = state.tabs.filter((candidate) => candidate.sessionId === state.sessionId)
        if (mine.length === 1) return
      }
      state.tabs = state.tabs.filter((candidate) => candidate !== tab)
      if (autoCollapse && state.tabs.filter((candidate) => candidate.sessionId === state.sessionId).length === 0) {
        state.expanded = false
      }
    },
    toggleExpanded() {
      state.toggleCalls += 1
      state.calls.push(['toggleExpanded'])
      state.expanded = !state.expanded
    }
  }
  return { state, sidebarRight }
}

const t = ctx.locale.bind('sidebarCloseAll')
const actionComponent = slotFor('sidebar.right.tab.document.actions').component
const filesComponent = slotFor('sidebar.right.tab.files.actions').component
const menuComponent = slotFor('sidebar.right.tab.menu.item').component

/** Invoke the button rendered by a header action. */
function clickHeader(component, sidebarRight, props = {}) {
  const button = buttonOf(component({ t, sessionId: 's1', absolutePath: '/workspace/project', sidebarRight, ...props }))
  button.props.onClick()
}

try {
  await test('declares only the services this single action needs', () => {
    assert.deepEqual(inject, ['slots', 'locale', 'sidebarRight'])
    assert.equal(loaded.length, 1)
  })

  await test('the package is UI-only: no search page, no host request, no host UI imports', () => {
    assert.equal(typeof moduleDefinition.factory, 'function')
    assert.equal(/\bfetch\s*\(/.test(clientSource), false)
    assert.equal(clientSource.includes('sidebarRightTabs'), false)
    assert.equal(clientSource.includes('@deepseek-ai/'), false, 'only React is required at runtime')
    assert.deepEqual(log.slots.map((entry) => entry.options.name).sort(), [
      'sidebar.right.tab.document.actions',
      'sidebar.right.tab.files.actions',
      'sidebar.right.tab.menu.item'
    ])
    assert.equal(/\bfetch\s*\(/.test(ctx.locale.register.toString()), false)
  })

  await test('the host entry is a passive carrier', async () => {
    const host = await import('../index.js')
    assert.equal(host.name, 'dsh-sidebar-close-all')
    assert.deepEqual(host.inject, [])
    assert.equal(typeof host.apply, 'function')
    assert.doesNotThrow(() => host.apply({}))
  })

  await test('registers the zh/en dictionaries with the plugin copy', () => {
    const dictionaries = log.locale.find((entry) => entry.ns === 'sidebarCloseAll')
    assert.ok(dictionaries, 'dictionary namespace registered')
    for (const locale of ['zh', 'en']) {
      for (const key of ['meta.title', 'meta.description', 'action.closeAll']) {
        assert.equal(typeof dictionaries.dicts[locale][key], 'string', `${locale}.${key}`)
      }
    }
    assert.equal(dictionaries.dicts.zh['action.closeAll'], '关闭全部页面并收起侧栏')
    assert.equal(dictionaries.dicts.en['action.closeAll'], 'Close all pages and fold sidebar')
  })

  await test('registers the preview header, Files header and tab-menu contributions', () => {
    for (const entry of log.slots) {
      assert.equal(typeof entry.component, 'function')
      assert.equal(entry.options.locale, 'sidebarCloseAll')
      assert.equal(entry.options.id, 'sidebar-close-all')
      assert.equal(typeof entry.options.label, 'function')
      assert.equal(entry.options.label(), 'Close all pages and fold sidebar')
      assert.equal(typeof entry.options.inject, 'function')
    }
    assert.equal(slotFor('sidebar.right.tab.document.actions').options.order, -5)
    assert.equal(slotFor('sidebar.right.tab.files.actions').options.order, 20)
    assert.equal(slotFor('sidebar.right.tab.menu.item').options.order, 20)
    assert.equal(slotFor('sidebar.right.tab.files.actions').component, actionComponent)
    assert.notEqual(menuComponent, actionComponent)
  })

  await test('the injected face hands the live sidebarRight service to the contributions', () => {
    const mock = { mounted: { getSnapshot: () => 's1' }, openTabs: { getSnapshot: () => [] } }
    const injected = makeCtx()
    injected.ctx.sidebarRight = mock
    apply(injected.ctx)
    for (const entry of injected.log.slots) {
      assert.deepEqual(entry.options.inject(), { sidebarRight: mock })
    }
    const real = slotFor('sidebar.right.tab.document.actions').options.inject()
    assert.deepEqual(real, { sidebarRight: ctx.sidebarRight })
  })

  await test('header button renders the icon, the native title and the accessible name', () => {
    const { sidebarRight } = sidebarModel()
    const html = renderToStaticMarkup(React.createElement(actionComponent, { t, sessionId: 's1', sidebarRight }))
    assert.match(html, /aria-label="Close all pages and fold sidebar"/)
    assert.match(html, /title="Close all pages and fold sidebar"/)
    assert.match(html, /class="dsca-iconbtn"/)
    assert.match(html, /<svg /)
    assert.match(html, /<path /)
    assert.match(html, /data-plugin="dsh-sidebar-close-all"/)
    assert.match(html, /--dsw-alias-label-secondary/)
  })

  await test('closes every page of the on-screen Session — any kind, docked or floating — and folds the sidebar', () => {
    const { state, sidebarRight } = sidebarModel({
      sessionId: 's1',
      expanded: true,
      tabs: [
        { sessionId: 's1', tabId: 'guide', kind: 'guide' },
        { sessionId: 's1', tabId: 'doc-a', kind: 'text' },
        { sessionId: 's1', tabId: 'files', kind: 'files' },
        { sessionId: 's1', tabId: 'term-1', kind: 'terminal' },
        { sessionId: 's1', tabId: 'float-1', kind: 'text' },
        { sessionId: 's2', tabId: 'other-session-tab', kind: 'text' }
      ]
    })
    clickHeader(actionComponent, sidebarRight)
    assert.deepEqual(state.calls, [
      ['close', 'guide'], ['close', 'doc-a'], ['close', 'files'], ['close', 'term-1'], ['close', 'float-1'],
      ['toggleExpanded']
    ])
    assert.deepEqual(state.tabs, [{ sessionId: 's2', tabId: 'other-session-tab', kind: 'text' }], 'other Sessions are untouched')
    assert.equal(state.expanded, false, 'sidebar ends folded')
    assert.equal(state.toggleCalls, 1)
  })

  await test('does not toggle again when closing the last page already collapsed the column', () => {
    const { state, sidebarRight } = sidebarModel({
      sessionId: 's1',
      expanded: true,
      autoCollapse: true,
      tabs: [
        { sessionId: 's1', tabId: 'doc-a', kind: 'text' },
        { sessionId: 's1', tabId: 'doc-b', kind: 'text' }
      ]
    })
    clickHeader(actionComponent, sidebarRight)
    assert.deepEqual(state.calls, [['close', 'doc-a'], ['close', 'doc-b']])
    assert.equal(state.expanded, false)
    assert.equal(state.toggleCalls, 0)
  })

  await test('an already collapsed sidebar stays collapsed (never re-expanded)', () => {
    const { state, sidebarRight } = sidebarModel({
      sessionId: 's1',
      expanded: false,
      tabs: [{ sessionId: 's1', tabId: 'doc-a', kind: 'text' }]
    })
    clickHeader(actionComponent, sidebarRight)
    assert.deepEqual(state.calls, [['close', 'doc-a']])
    assert.equal(state.expanded, false)
    assert.equal(state.toggleCalls, 0)
  })

  await test('a guide that is the sole docked page is folded away by the host collapse rule', () => {
    const { state, sidebarRight } = sidebarModel({
      sessionId: 's1',
      expanded: true,
      refuseSoleGuide: true,
      tabs: [{ sessionId: 's1', tabId: 'guide', kind: 'guide' }]
    })
    clickHeader(actionComponent, sidebarRight)
    assert.deepEqual(state.calls, [['close', 'guide'], ['toggleExpanded']])
    assert.equal(state.tabs.length, 1, 'the host kept the sole guide tab')
    assert.equal(state.expanded, false, 'but the column is folded')
  })

  await test('one failing close handler does not stop the remaining closes or the fold', () => {
    const { state, sidebarRight } = sidebarModel({
      sessionId: 's1',
      expanded: true,
      failures: ['doc-b'],
      tabs: [
        { sessionId: 's1', tabId: 'doc-a', kind: 'text' },
        { sessionId: 's1', tabId: 'doc-b', kind: 'text' },
        { sessionId: 's1', tabId: 'doc-c', kind: 'text' }
      ]
    })
    const warn = console.warn
    const warnings = []
    console.warn = (...args) => { warnings.push(args) }
    try {
      clickHeader(actionComponent, sidebarRight)
    } finally {
      console.warn = warn
    }
    assert.deepEqual(state.calls, [['close', 'doc-a'], ['close', 'doc-b'], ['close', 'doc-c'], ['toggleExpanded']])
    assert.deepEqual(state.tabs, [{ sessionId: 's1', tabId: 'doc-b', kind: 'text' }], 'the page whose cleanup threw was kept')
    assert.equal(state.expanded, false)
    assert.equal(warnings.length, 1)
  })

  await test('no on-screen Session: nothing is closed and nothing is folded', () => {
    for (const sessionId of [undefined, null]) {
      const { state, sidebarRight } = sidebarModel({
        sessionId,
        expanded: true,
        tabs: [{ sessionId: 's1', tabId: 'doc-a', kind: 'text' }]
      })
      clickHeader(actionComponent, sidebarRight)
      assert.deepEqual(state.calls, [])
      assert.equal(state.expanded, true)
    }
  })

  await test('an empty or unavailable inventory still lets the action fold an expanded sidebar', () => {
    const { state, sidebarRight } = sidebarModel({ sessionId: 's1', expanded: true, tabs: [] })
    clickHeader(actionComponent, sidebarRight)
    assert.deepEqual(state.calls, [['toggleExpanded']])
    assert.equal(state.expanded, false)

    const { state: s2, sidebarRight: r2 } = sidebarModel({ sessionId: 's1', expanded: true, tabs: [] })
    r2.openTabs = { getSnapshot: () => { throw new Error('torn down') } }
    clickHeader(actionComponent, r2)
    assert.deepEqual(s2.calls, [['toggleExpanded']])
  })

  await test('a missing sidebarRight service is a no-op, not a crash', () => {
    for (const value of [undefined, null]) {
      assert.doesNotThrow(() => clickHeader(actionComponent, value))
      assert.doesNotThrow(() => clickHeader(filesComponent, value))
    }
  })

  await test('duplicate inventory rows for one tab produce a single close call', () => {
    const { state, sidebarRight } = sidebarModel({
      sessionId: 's1',
      expanded: false,
      tabs: [
        { sessionId: 's1', tabId: 'doc-a', kind: 'text' },
        { sessionId: 's1', tabId: 'doc-a', kind: 'text' }
      ]
    })
    clickHeader(actionComponent, sidebarRight)
    assert.deepEqual(state.calls, [['close', 'doc-a']])
  })

  await test('the Files header button performs the same action', () => {
    const { state, sidebarRight } = sidebarModel({
      sessionId: 's1',
      expanded: true,
      tabs: [{ sessionId: 's1', tabId: 'files', kind: 'files' }, { sessionId: 's1', tabId: 'doc-a', kind: 'text' }]
    })
    clickHeader(filesComponent, sidebarRight)
    assert.deepEqual(state.calls, [['close', 'files'], ['close', 'doc-a'], ['toggleExpanded']])
    assert.equal(state.expanded, false)
  })

  await test('the tab-menu row dismisses the menu first, then runs the same action', () => {
    const { state, sidebarRight } = sidebarModel({
      sessionId: 's1',
      expanded: true,
      tabs: [{ sessionId: 's1', tabId: 'doc-a', kind: 'text' }, { sessionId: 's1', tabId: 'doc-b', kind: 'text' }]
    })
    const events = []
    const realToggle = sidebarRight.toggleExpanded
    sidebarRight.toggleExpanded = () => { events.push('toggle'); realToggle() }
    const realClose = sidebarRight.close
    sidebarRight.close = (tabId) => { events.push(`close:${tabId}`); realClose(tabId) }

    const row = buttonOf(menuComponent({ t, sessionId: 's1', dismiss: () => events.push('dismiss'), sidebarRight }))
    assert.equal(row.props.role, 'menuitem')
    assert.equal(row.props.type, 'button')
    assert.equal(row.props.className, 'dsca-menu-item')
    row.props.onClick()
    assert.deepEqual(events, ['dismiss', 'close:doc-a', 'close:doc-b', 'toggle'])
    assert.equal(state.expanded, false)
  })

  await test('the tab-menu row is hidden without a sidebar service or Session, and tolerates a missing dismiss', () => {
    const { sidebarRight } = sidebarModel()
    assert.equal(menuComponent({ t, sessionId: 's1', sidebarRight: undefined, dismiss: () => {} }), null)
    assert.equal(menuComponent({ t, sessionId: undefined, sidebarRight, dismiss: () => {} }), null)
    const html = renderToStaticMarkup(React.createElement(menuComponent, { t, sessionId: 's1', sidebarRight }))
    assert.match(html, /role="menuitem"/)
    assert.match(html, />Close all pages and fold sidebar</)
    assert.match(html, /class="dsca-menu-item"/)
    const { state, sidebarRight: r2 } = sidebarModel({
      sessionId: 's1', expanded: true, tabs: [{ sessionId: 's1', tabId: 'doc-a', kind: 'text' }]
    })
    const props = { t, sessionId: 's1', sidebarRight: r2 }
    assert.doesNotThrow(() => buttonOf(menuComponent(props)).props.onClick())
    assert.equal(state.expanded, false)
  })

  await test('copy, icon and package metadata are wired for the Plugins page', () => {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    assert.equal(manifest.name, 'dsh-sidebar-close-all')
    assert.equal(manifest.version, '1.0.0')
    assert.equal(manifest.license, 'SEE LICENSE IN LICENSE')
    const licenseText = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8')
    assert.match(licenseText, /^MIT \+ NO CLAUDE License \(MITNC-1\.0\)\nSPDX-License-Identifier: LicenseRef-MITNC-1\.0\n\nCopyright \(c\) 2026 physicsuniverse\n/)
    assert.match(licenseText, /NO CLAUDE EXCLUSION AND RESERVATION OF RIGHTS/)
    assert.equal(manifest.private, undefined, 'the package is meant to be published')
    assert.equal(manifest.engines.dsh, '^0.3.0-rc.3')
    assert.match(manifest.repository.url, /github\.com\/physicsuniverse\/dsh-sidebar-close-all(\.git)?$/)
    assert.deepEqual(Object.keys(manifest.dependencies ?? {}), [], 'no runtime dependencies')
    assert.equal(manifest.scripts.test, 'node tests/client-harness.mjs')
    assert.equal(manifest.exports['./client'], './client.js')
    assert.deepEqual(manifest.exports['./locale/*.json'], './locale/*.json')
    assert.equal(manifest.exports['./icon'], './icon.svg')
    assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
    assert.equal(manifest.dsh.client.platform, 'web')
    assert.equal(manifest.dsh.client.immediately, true)
    for (const file of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/zh.json', 'locale/en.json', 'icon.svg']) {
      assert.ok(manifest.files.includes(file) || manifest.files.some((pattern) => pattern.endsWith('*.json')), file)
    }
    const zh = JSON.parse(readFileSync(new URL('../locale/zh.json', import.meta.url), 'utf8'))
    const en = JSON.parse(readFileSync(new URL('../locale/en.json', import.meta.url), 'utf8'))
    assert.equal(zh.meta.title, '关闭全部页面并收起侧栏')
    assert.equal(en.meta.title, 'Close all pages and fold sidebar')
    assert.ok(en.meta.description.length > 40)
    assert.ok(zh.meta.description.length > 20)
    const icon = readFileSync(new URL('../icon.svg', import.meta.url), 'utf8')
    assert.match(icon, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 64 64"/)
    assert.equal(icon.includes('dshSidebarCloseAllBg'), true)
    const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
    assert.match(patch, /id: dsh-sidebar-close-all/)
    assert.match(patch, /name: dsh-sidebar-close-all/)
  })
} finally {
  console.log(`\n${passed} passed, ${failed} failed`)
}
if (failed > 0) process.exitCode = 1
