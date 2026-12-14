import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { apps } from '../apps.ts'

// docs/14-styling.md の観察。8 つのアプリの /lab/styling を本番のビルドで開き、次を表で出す。
// 1. サーバーが返す HTML に CSS がどう入っているか（<link> か <style> か、ほかのページにも届くか）
// 2. JS を切ったとき（ハイドレーションの前に相当）と JS ありのときの、計算されたスタイル
// 3. 生成されたセレクタ（要素に付いた属性・クラス、要素に当たった color のルール、Shadow DOM か）
// 4. 状態でクラスとスタイルを切り替えたときの結果
// 使い方: pnpm build の後に pnpm --filter e2e styling（サーバーは E2E と同じく Playwright が立てて止める）

const LAB = '/lab/styling'
/** ラボの CSS にだけある色（子の .title と親の .title）。届いた CSS がラボのものかの目印 */
const MARKERS = [/#15803d/i, /#1d4ed8/i]
const hasLabCss = (css: string) => MARKERS.some((m) => m.test(css))

type Delivery = { links: string[]; styles: string[]; summary: string }
type Probe = Record<string, string>
type Row = {
  app: string
  page: Delivery
  other: Delivery
  noJs: Probe
  js: Probe
  selectors: Probe
  toggled: Probe
}

const rows: Row[] = []

test.describe.configure({ mode: 'serial' })

/** HTML の <link rel="stylesheet"> と <style> を拾い、ラボの CSS がどちらで届くかをまとめる */
const delivery = async (request: APIRequestContext, base: string, path: string): Promise<Delivery> => {
  const res = await request.get(base + path)
  const html = await res.text()
  const links: string[] = []
  const styles: string[] = []
  let labLinks = 0
  for (const [tag] of html.matchAll(/<link\b[^>]*>/g)) {
    if (!/rel="?stylesheet"?/.test(tag)) continue
    const href = tag.match(/href="([^"]+)"/)?.[1]
    if (!href) continue
    const url = new URL(href, base)
    // 外部のオリジン（React Router の雛形の Google Fonts）は取りに行かない
    if (url.origin !== base) {
      links.push(`${url.origin}（外部。取りに行かない）`)
      continue
    }
    const lab = hasLabCss(await (await request.get(url.href)).text())
    if (lab) labLinks += 1
    const media = tag.match(/media="([^"]+)"/)?.[1]
    links.push(`${href.split('/').pop()}${media ? `（media=${media}）` : ''}${lab ? ' ★' : ''}`)
  }
  let labStyles = 0
  for (const [, body] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) {
    const lab = hasLabCss(body ?? '')
    if (lab) labStyles += 1
    styles.push(`${(body ?? '').length}B${lab ? ' ★' : ''}`)
  }
  const summary = `link ${links.length}（ラボ ${labLinks}）・style ${styles.length}（ラボ ${labStyles}）`
  return { links, styles, summary }
}

const hex = (value: string) => {
  const m = value.match(/^rgba?\((\d+), (\d+), (\d+)\)$/)
  if (!m) return value
  return `#${m
    .slice(1, 4)
    .map((n) => Number(n).toString(16).padStart(2, '0'))
    .join('')}`
}

/**
 * カード N（1〜3）。Playwright の locator は open な shadow root の中も探すが、shadow root の中の要素は
 * 外の要素の後に並ぶ（Angular の ShadowDom のカード）。nth ではなく見出しの文字で選ぶ
 */
const card = (page: Page, n: number) => page.getByTestId('card').filter({ hasText: `カード ${n}` })

/** 計算されたスタイル */
const probe = async (page: Page): Promise<Probe> => {
  const out: Probe = {}
  const read = async (loc: Locator, prop: string) => {
    if ((await loc.count()) === 0) return '-'
    return hex(await loc.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop))
  }
  out['親 .title の色'] = await read(page.getByTestId('page-title'), 'color')
  for (const n of [1, 2, 3]) out[`子 ${n} .title の色`] = await read(card(page, n).getByTestId('card-title'), 'color')
  out['親 .meta の大きさ'] = await read(page.getByTestId('page-meta'), 'font-size')
  for (const n of [1, 2, 3]) {
    out[`子 ${n} .meta の下線`] = await read(card(page, n).getByTestId('card-meta'), 'text-decoration-line')
  }
  out['グローバル vs コンポーネント'] = await read(page.getByTestId('global-vs-component'), 'color')
  out['Tailwind vs コンポーネント'] = await read(page.getByTestId('tailwind-vs-component'), 'color')
  out['選択中のカード 1 の背景'] = await read(card(page, 1), 'background-color')
  out['選択中のカード 1 の枠'] = await read(card(page, 1), 'border-top-color')
  return out
}

/** 要素に付いた属性・クラスと、その要素に当たる color のルールのセレクタ */
const selectorsOf = async (loc: Locator) => {
  if ((await loc.count()) === 0) return '-'
  return loc.evaluate((el) => {
    const root = el.getRootNode()
    const shadow = root instanceof ShadowRoot
    const attrs = [...el.attributes]
      .filter((a) => !['data-testid', 'aria-pressed', 'type', 'style'].includes(a.name))
      .map((a) => (a.value ? `${a.name}="${a.value}"` : a.name))
      .join(' ')
    const sheets = [...(root as Document | ShadowRoot).styleSheets, ...(root as Document | ShadowRoot).adoptedStyleSheets]
    const found: string[] = []
    const walk = (rules: CSSRuleList, layer: string) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule) {
          let hit: boolean
          try {
            hit = el.matches(rule.selectorText)
          } catch {
            hit = false
          }
          if (hit && rule.style.color) found.push(`${layer}${rule.selectorText}`)
        } else if (rule instanceof CSSLayerBlockRule) {
          walk(rule.cssRules, `@layer ${rule.name} `)
        } else if ('cssRules' in rule) {
          walk((rule as CSSGroupingRule).cssRules, layer)
        }
      }
    }
    for (const sheet of sheets) {
      try {
        walk(sheet.cssRules, '')
      } catch {
        // 読めないシート（別オリジン）は飛ばす
      }
    }
    return `${shadow ? '[shadow root の中] ' : ''}<${el.tagName.toLowerCase()} ${attrs}> ← ${found.join(' , ') || '（なし）'}`
  }, null)
}

for (const app of apps) {
  test(app.name, async ({ browser, request }) => {
    const base = `http://localhost:${app.port}`
    const row: Row = {
      app: app.name,
      page: await delivery(request, base, LAB),
      other: await delivery(request, base, '/login'),
      noJs: {},
      js: {},
      selectors: {},
      toggled: {},
    }

    // JS を切る: サーバーが返した HTML と CSS だけでの見た目（ハイドレーションの前の見た目）
    const noJs = await browser.newContext({ javaScriptEnabled: false })
    const p1 = await noJs.newPage()
    await p1.goto(base + LAB, { waitUntil: 'load' })
    row.noJs = await probe(p1)
    await noJs.close()

    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    await page.goto(base + LAB, { waitUntil: 'networkidle' })
    await expect(page.getByTestId('card')).toHaveCount(3)
    row.js = await probe(page)
    row.selectors['親 .title'] = await selectorsOf(page.getByTestId('page-title'))
    for (const n of [1, 2, 3]) row.selectors[`子 ${n} .title`] = await selectorsOf(card(page, n).getByTestId('card-title'))
    row.selectors['グローバル vs コンポーネント'] = await selectorsOf(page.getByTestId('global-vs-component'))
    row.selectors['Tailwind vs コンポーネント'] = await selectorsOf(page.getByTestId('tailwind-vs-component'))

    // 状態で切り替える: カード 2 を選び、強調の色を変える（ハイドレーションが済むまで押し直す）
    const card2 = card(page, 2)
    await expect(async () => {
      await card2.click()
      await expect(card2).toHaveAttribute('aria-pressed', 'true', { timeout: 500 })
    }).toPass({ timeout: 15_000 })
    const before = await card2.evaluate((el) => getComputedStyle(el).borderTopColor)
    await page.getByTestId('accent').click()
    await expect.poll(() => card2.evaluate((el) => getComputedStyle(el).borderTopColor)).not.toBe(before)
    row.toggled['カード 2 の背景'] = hex(await card2.evaluate((el) => getComputedStyle(el).backgroundColor))
    row.toggled['カード 2 の枠（切り替え前 → 後）'] =
      `${hex(before)} → ${hex(await card2.evaluate((el) => getComputedStyle(el).borderTopColor))}`
    row.toggled['カード 2 の属性'] = await card2.evaluate((el) =>
      [...el.attributes]
        .filter((a) => ['class', 'style'].includes(a.name) || a.name.startsWith('data-v') || a.name.startsWith('_ng'))
        .map((a) => `${a.name}="${a.value}"`)
        .join(' '),
    )
    row.toggled['カード 1 の背景'] = hex(
      await card(page, 1).evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    await ctx.close()
    rows.push(row)
  })
}

const table = (title: string, pick: (row: Row) => Probe) => {
  const keys = [...new Set(rows.flatMap((row) => Object.keys(pick(row))))]
  const lines = [`### ${title}`, '', `| | ${rows.map((r) => r.app).join(' | ')} |`, `| --- |${rows.map(() => ' --- |').join('')}`]
  for (const key of keys) lines.push(`| ${key} | ${rows.map((r) => (pick(r)[key] ?? '-').replaceAll('|', '\\|')).join(' | ')} |`)
  return lines.join('\n')
}

test.afterAll(() => {
  const out: string[] = []
  out.push('### CSS の届き方（★ はラボの CSS を含む）', '')
  out.push('| アプリ | /lab/styling | /login | /lab/styling の link | /lab/styling の style |', '| --- | --- | --- | --- | --- |')
  for (const r of rows) {
    out.push(`| ${r.app} | ${r.page.summary} | ${r.other.summary} | ${r.page.links.join('<br>')} | ${r.page.styles.join(', ')} |`)
  }
  out.push('', table('JS を切ったとき', (r) => r.noJs), '', table('JS ありのとき', (r) => r.js), '')
  out.push(table('状態で切り替えた後', (r) => r.toggled), '')
  out.push('### 生成されたセレクタ', '')
  for (const r of rows) {
    out.push(`#### ${r.app}`, '')
    for (const [k, v] of Object.entries(r.selectors)) out.push(`- ${k}: \`${v}\``)
    out.push('')
  }
  console.log(out.join('\n'))
})
