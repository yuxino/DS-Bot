import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'

const root = fileURLToPath(new URL('../..', import.meta.url))

// The signing form used to be content-box, so its 48px indent pushed Open again
// and Cancel past the tile and onto the wrapped instruction.
const connectorsSource = readFileSync(new URL('../../src/client/connectors-page.js', import.meta.url), 'utf8')
assert.match(connectorsSource, /\.bt-app\[data-signing\] \.bt-connector-form\{[^}]*box-sizing:border-box/)
assert.match(connectorsSource, /\.bt-app\[data-signing\] \.bt-connector-wait\{[^}]*flex:1 1 100%/)

const { outputFiles } = await build({
  stdin: {
    contents: `
      import { createElement as h, Fragment } from 'react'
      import { createRoot } from 'react-dom/client'
      import { installLocale } from './src/client/i18n.js'
      import './src/client/locales/all.js'
      import { ConnectorsPage } from './src/client/connectors-page.js'
      import { CONNECTOR_CSS, codeCopies } from './src/client/connectors.js'
      import { CONNECTORS_PAGE_CSS } from './src/client/connectors-page.js'
      import { SHELL_CSS } from './src/client/styles.js'
      import { ServicesForm, SERVICES_CSS } from './src/client/services-settings.js'
      import { SettingRow, SettingSection } from './src/client/ui/controls.js'
      function fakeLocale(initial) {
        let active = initial
        const dicts = new Map()
        return {
          dicts,
          setActive() {},
          subscribe: (fn) => { fn(); return () => {} },
          addLanguage: () => () => {},
          register: (ns, localeOrMap, dict) => {
            const pairs = typeof localeOrMap === 'string' ? [[localeOrMap, dict]] : Object.entries(localeOrMap ?? {})
            if (!dicts.has(ns)) dicts.set(ns, new Map())
            const map = dicts.get(ns)
            for (const [loc, d] of pairs) map.set(String(loc).toLowerCase(), d)
            return () => {}
          },
          bind: ns => (key, params) => {
            const text = (active !== 'en' ? dicts.get(ns)?.get(active.toLowerCase())?.[key] : undefined) ?? key
            return params ? text.replace(/\\{(\\w+)\\}/g, (match, name) => (name in params ? String(params[name]) : match)) : text
          },
          getLocale: () => ({ active, locales: [{ id: active }] }),
          getSnapshot: () => ({ revision: 1 }),
        }
      }
      const REASON = 'another provider already answers as deepseek-asr: Speech provider already registered: deepseek-asr'
      const github = {
        id: 'github', name: 'GitHub', category: 'dev', auth: { kind: 'oauth', token: true },
        state: 'connecting',
        pending: { kind: 'device', userCode: 'ABCD-1234', verificationUri: 'https://github.com/login/device', expiresAt: 4102444800000 },
      }
      const linear = {
        id: 'linear', name: 'Linear', category: 'dev', auth: { kind: 'oauth', token: true },
        state: 'connecting',
        pending: { kind: 'browser', url: 'https://linear.app/oauth/authorize' },
      }
      window.__LAYOUT__ = {
        css: [SHELL_CSS, CONNECTORS_PAGE_CSS, CONNECTOR_CSS, SERVICES_CSS].join('\\n'),
        mount(el) {
          installLocale(fakeLocale('zh'))
          codeCopies.set('ABCD-1234', 1)
          if (!el._root) el._root = createRoot(el)
          const actions = {
            connectorConnect: () => Promise.resolve({ connectors: [] }),
            connectorCancel: () => Promise.resolve({ connectors: [] }),
            connectorSignInCode: () => Promise.resolve({}),
            connectorClient: () => Promise.resolve({}),
          }
          el._root.render(h(Fragment, null,
            h('div', { className: 'bt-ui-dialog-mask', 'data-variant': 'console' },
              h('div', { className: 'bt-ui-dialog bt-settings', 'data-variant': 'console' },
                h('nav', { className: 'bt-settings-nav' }, 'Settings'),
                h('div', { className: 'bt-settings-main' },
                  h('div', { className: 'bt-settings-scroll bt-settings-page' },
                    h(ConnectorsPage, { roster: { connectors: { connectors: [github, linear], mail: { accounts: [] } } }, actions }),
                    h(ServicesForm, {
                      status: {
                        key: { configured: true },
                        preferences: { ocr: true, tts: 'system', voice: 'stella' },
                        ocr: { supported: true, enabled: true, configured: true },
                        tts: { supported: true, enabled: true, configured: true },
                        speech: { enabled: true, registered: false, configured: true, ready: false, reason: REASON },
                      },
                      selection: { providerId: 'deepseek-asr', language: 'auto' },
                      speechAvailable: true,
                      pluginsAvailable: true,
                      save: () => {},
                      selectAsr: () => {},
                      stopAsr: () => {},
                      onOpenModels: () => {},
                      onOpenPlugins: () => {},
                      Section: SettingSection,
                      Row: SettingRow,
                      Switch: () => null,
                      Segmented: () => null,
                    })))))))
        },
      }
    `,
    resolveDir: root,
  },
  bundle: true, format: 'iife', platform: 'browser', write: false, logLevel: 'silent',
})

function launchBrowser() {
  const options = {
    headless: true,
    ...(process.env.BROWSER_EXECUTABLE_PATH ? { executablePath: process.env.BROWSER_EXECUTABLE_PATH } : { executablePath: '/opt/google/chrome/chrome' }),
  }
  return chromium.launch(options).catch(() => chromium.launch({ channel: 'chrome', headless: true }))
}

const measureSource = `(() => {
  const inside = (host, el) => {
    const a = host.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    return b.width > 0 && b.left >= a.left - 1 && b.right <= a.right + 1 && b.top >= a.top - 1 && b.bottom <= a.bottom + 1
  }
  const overlaps = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1
  const linesOf = (el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return [...range.getClientRects()].filter(box => box.width > 0 && box.height > 0)
  }
  const tileReport = (tile) => {
    const box = tile.getBoundingClientRect()
    const wait = tile.querySelector('.bt-connector-wait')
    const actions = [...tile.querySelectorAll('.bt-connector-form-row .bt-connector-link, .bt-connector-form-row .bt-soft')]
    const waitBox = wait ? wait.getBoundingClientRect() : null
    return {
      name: tile.querySelector('.bt-app-name')?.textContent ?? '',
      width: Math.round(box.width),
      signing: tile.hasAttribute('data-signing'),
      waitOverflow: Boolean(wait && wait.scrollWidth > wait.clientWidth + 1),
      actionsBelowWait: wait ? actions.every(button => button.getBoundingClientRect().top >= waitBox.bottom - 1) : true,
      actionsInside: actions.every(button => inside(tile, button)),
      actionsOverlapWait: Boolean(wait && actions.some(button => overlaps(button.getBoundingClientRect(), waitBox))),
      outside: [...tile.querySelectorAll('button, code, .bt-connector-copied')].filter(el => !inside(tile, el)).map(el => el.textContent.trim()),
    }
  }
  const tiles = [...document.querySelectorAll('.bt-app')].map(tileReport)
  const row = document.querySelector('[data-setting="svc-asr"]')
  const label = row.querySelector('.bt-set-copy > span')
  const pill = row.querySelector('.bt-svc-state')
  const card = row.closest('.bt-set-card')
  const labelLines = linesOf(label)
  const pillLines = linesOf(pill)
  return {
    tiles,
    label: {
      text: label.textContent.trim(),
      lines: labelLines.length,
      widest: Math.round(Math.max(...labelLines.map(box => box.width))),
    },
    pill: {
      lines: pillLines.length,
      overflow: pill.scrollWidth > pill.clientWidth + 1,
    },
    rowOutside: [...row.querySelectorAll('*')].filter(el => {
      const host = card.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      return box.width > 0 && (box.right > host.right + 1 || box.left < host.left - 1)
    }).map(el => el.textContent.trim().slice(0, 40)),
  }
})()`

test('device sign-in actions stay inside the catalog tile and a long speech error does not squeeze its label', async (t) => {
  let browser
  try {
    browser = await launchBrowser()
  } catch (error) {
    if (!process.env.CI && /not found|doesn't exist|not installed/i.test(error.message)) {
      t.skip('Chromium or Chrome is required for the narrow layout regression')
      return
    }
    throw error
  }
  try {
    for (const width of [1280, 560]) {
      const page = await browser.newPage({ viewport: { width, height: 1400 } })
      try {
        await page.addInitScript(() => {
          Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.resolve() } })
        })
        await page.setContent('<!doctype html><html><head><meta charset="utf-8"><style id="s"></style></head><body data-bt-effects="off" style="margin:0;background:#fff;font-family:\'WenQuanYi Micro Hei\',sans-serif"><div id="root"></div></body></html>')
        await page.addScriptTag({ content: outputFiles[0].text })
        const report = await page.evaluate(async (source) => {
          document.getElementById('s').textContent = window.__LAYOUT__.css
          window.__LAYOUT__.mount(document.getElementById('root'))
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          return eval(source)
        }, measureSource)
        const github = report.tiles.find(tile => tile.name.startsWith('GitHub'))
        const mailbox = report.tiles.find(tile => tile.name.includes('邮箱'))
        const linear = report.tiles.find(tile => tile.name.startsWith('Linear'))
        assert.ok(github, JSON.stringify(report.tiles))
        assert.equal(github.actionsInside, true, JSON.stringify(report))
        assert.equal(github.actionsOverlapWait, false, JSON.stringify(report))
        assert.equal(github.actionsBelowWait, true, JSON.stringify(report))
        assert.equal(github.waitOverflow, false, JSON.stringify(report))
        assert.deepEqual(github.outside, [], JSON.stringify(report))
        assert.ok(mailbox, JSON.stringify(report.tiles))
        assert.equal(mailbox.width, github.width, JSON.stringify(report.tiles))
        assert.ok(linear?.signing, JSON.stringify(report.tiles))
        assert.equal(linear.actionsInside, true, JSON.stringify(report))
        assert.equal(linear.actionsOverlapWait, false, JSON.stringify(report))
        assert.equal(linear.actionsBelowWait, true, JSON.stringify(report))
        assert.equal(linear.waitOverflow, false, JSON.stringify(report))
        assert.equal(report.label.text, '语音识别', JSON.stringify(report.label))
        assert.equal(report.label.lines, 1, JSON.stringify(report.label))
        assert.ok(report.label.widest > 40, JSON.stringify(report.label))
        assert.ok(report.pill.lines > 1, JSON.stringify(report.pill))
        assert.equal(report.pill.overflow, false, JSON.stringify(report.pill))
        assert.deepEqual(report.rowOutside, [], JSON.stringify(report.rowOutside))
      } finally { await page.close() }
    }
  } finally { await browser.close() }
})
