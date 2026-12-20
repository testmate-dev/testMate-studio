// Licensed to the Software Freedom Conservancy (SFC) under one
// or more contributor license agreements.  See the NOTICE file
// distributed with this work for additional information
// regarding copyright ownership.  The SFC licenses this file
// to you under the Apache License, Version 2.0 (the
// "License"); you may not use this file except in compliance
// with the License.  You may obtain a copy of the License at
//
//   http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

// Heuristics that rank recorded locators by how likely they are to keep
// finding the same element after the page changes. Every locator handed in
// already finds the recorded element, so ranking only changes which one
// playback tries first.

/** Attributes added for testing, strongest first */
export const TEST_ATTRIBUTES = ['data-testid', 'data-test-id', 'data-test', 'data-cy', 'data-qa']

/** Attributes worth using in a CSS selector when their value is stable */
export const STABLE_ATTRIBUTES = [...TEST_ATTRIBUTES, 'name', 'aria-label', 'for', 'placeholder', 'title', 'alt']

// How strong each kind of locator is before the penalties below. The
// hundreds give the order between kinds: id, then CSS selectors, then name,
// then link text, then XPath. Within a kind the stronger hooks come first.
const BASE_SCORES: Record<string, number> = {
  id: 400,
  'css:data-attr': 390,
  'css:name-value': 380,
  'css:label-for': 375,
  'css:aria-label': 370,
  'css:path': 360,
  'css:placeholder': 350,
  'css:finder': 340,
  name: 300,
  linkText: 250,
  'xpath:attributes': 150,
  'xpath:row': 148,
  'xpath:link': 145,
  'xpath:img': 145,
  'xpath:path': 140,
  'xpath:href': 130,
  'xpath:idRelative': 120,
  'xpath:innerText': 110,
  'xpath:position': 100,
}
const DEFAULT_SCORE = 50

// A generated or numbered value is used only when nothing else works
const DYNAMIC_PENALTY = 1000
const NOT_UNIQUE_PENALTY = 150
const POSITION_PENALTY = 10
const UTILITY_CLASS_PENALTY = 15
// A CSS selector or path made only of tags and positions says nothing about
// the element, so it falls below name and link text
const ANONYMOUS_PENALTY = 150
const ANONYMOUS_CHECKED = ['css:path', 'css:finder', 'xpath:path']

/**
 * Patterns for ids, names and classes that frameworks and templates generate,
 * so they change between page loads, builds or rows. One entry per kind of
 * value; add new ones here.
 */
export const GENERATED_VALUE_PATTERNS = [
  // React useId and libraries built on it: :r5:, radix-:r1:, react-aria-:R2a6:
  /:[rR][0-9a-zA-Z]*:/,
  /^:[a-z0-9]+:$/i,
  // Numbered parts: textfield-id-3, 3-tbl-tf-id, row_5_name, items[2].qty,
  // mat-input-0, cdk-overlay-2, pr_id_12, __BVID__23, dijit_form_TextBox_0
  /(^|[-_:.\s[\]])\d+($|[-_:.\s[\]])/,
  // Counters glued to a word: j_idt23, ctl03 (not ctl00), row12, field3,
  // vs1__combobox, ng-tns-c12-3
  /(^|[-_:.])(j_?idt?|j_id|idt|uid|id|gen|auto|comp|tmp|temp|item|row|col|cell|field|input|elem|el|node|opt|option|tab|panel|menu|dialog|modal|popup|tooltip|vs|c|ctl(?!00(?!\d)))\d+($|[-_:.])/i,
  // Framework and library prefixes that are generated whatever follows
  /^(ember\d|ext-gen|ext-comp|x-auto-|yui_|gwt-uid|ui-id-|mui-\d|headlessui-|radix-|react-select-\d|react-aria|downshift-|rc-tabs-|rc_select_|__bvid__|el-id-|uniqName_|jsx-|svelte-|css-|sc-|emotion-|ng-tns-|ng-star-|mce_\d|select2-.*-result-)/i,
  // Timestamps and long counters
  /\d{4,}/,
]

const HEX_RUN = /[0-9a-f]{8,}/i

export interface ScoreOptions {
  /** how many elements the locator finds, when known */
  matches?: number
  /** tells whether a value is generated */
  isDynamic?: (value: string) => boolean
}

export interface RankOptions {
  /** returns how many elements a locator finds */
  countMatches?: (locator: string) => number | undefined
  /** tells whether a value is generated */
  isDynamic?: (value: string) => boolean
}

/** One element on the path from an anchor down to a target. */
export interface PathStep {
  /** whether the step identifies its element (an id, class or attribute) */
  named: boolean
  /** index among same-tag siblings, or null when it is the only one */
  position: number | null
  css: string
  xpath: { tag: string; predicates: string }
}

/** Renders the kept steps of a path as a selector. */
export type PathRenderer = (steps: PathStep[], keep: boolean[], positioned: Set<number>) => string

const countTransitions = (text: string) => {
  let transitions = 0
  for (let i = 1; i < text.length; i++) {
    if (/\d/.test(text[i]) !== /\d/.test(text[i - 1])) transitions++
  }
  return transitions
}

/**
 * Tells whether an id, class or attribute value looks generated or numbered,
 * such as `ember1234`, `:r5:`, `textfield-id-3`, `j_idt23`, a UUID or a
 * CSS-in-JS hash, rather than a fixed name written by a developer.
 *
 * @param value the value to check
 */
export function isDynamicValue(value: unknown): boolean {
  const text = String(value || '').trim()
  if (!text) return false
  if (GENERATED_VALUE_PATTERNS.some(pattern => pattern.test(text))) return true
  // UUIDs and other long hex runs
  if (HEX_RUN.test(text) && /\d/.test(text) && /[a-f]/i.test(text)) return true
  // Hashes mix letters and digits, e.g. a1B2c or Button_x9k3q
  return text.split(/[-_:.]/).some(part => part.length >= 5 && countTransitions(part) >= 3)
}

// Utility classes are a known prefix followed by a utility value, such as
// mt-4, text-sm, bg-indigo-600 or col-md-6. Requiring the value keeps names
// like order-summary or text-input out.
const UTILITY_PREFIX =
  '-?(?:m[trblxyse]?|p[trblxyse]?|space-[xy]|gap(?:-[xy])?|w|h|size|min-w|max-w|min-h|max-h|text|font|leading|' +
  'tracking|bg|from|via|to|border(?:-[trblxyse])?|rounded(?:-[trblse]{1,2})?|shadow|ring(?:-offset)?|outline|' +
  'opacity|z|order|col(?:-span|-start|-end)?|row(?:-span|-start|-end)?|grid-cols|grid-rows|flex|grow|shrink|basis|' +
  'items|justify|content|self|place-(?:items|content|self)|top|left|right|bottom|inset(?:-[xy])?|' +
  'overflow(?:-[xy])?|cursor|select|transition|duration|ease|delay|animate|scale|rotate|translate-[xy]|' +
  'decoration|underline-offset|fill|stroke|divide(?:-[xy])?|d|align|float|fs|fw|lh|g[xy]?)'
const UTILITY_VALUE =
  '(?:\\d+(?:\\.\\d+)?|px|auto|full|screen|min|max|fit|none|0|xs|sm|base|md|lg|xl|xxl|\\d?xl|' +
  '(?:xs|sm|md|lg|xl|xxl)-\\d+|[a-z]+-\\d{2,3}|white|black|transparent|current|inherit|center|start|end|between|' +
  'around|evenly|stretch|baseline|bold|semibold|medium|normal|light|thin|extrabold|pointer|default|hidden|visible|' +
  'scroll|wrap|nowrap|col|row|tight|snug|relaxed|loose|wide|wider|widest|inner|inset|all|colors|transform|in|out|' +
  'in-out|linear|flex|block|inline|grid|[xy]-\\d+(?:\\.\\d+)?)'
const UTILITY_CLASS = new RegExp(`^${UTILITY_PREFIX}-${UTILITY_VALUE}$`)
const UTILITY_WORDS = new Set([
  'flex', 'grid', 'block', 'inline', 'inline-block', 'inline-flex', 'hidden', 'contents', 'table', 'relative', 'absolute',
  'fixed', 'sticky', 'static', 'container', 'truncate', 'underline', 'uppercase', 'lowercase', 'capitalize', 'italic',
  'sr-only', 'not-sr-only', 'grow', 'shrink', 'rounded', 'shadow', 'border', 'outline', 'ring', 'transition', 'antialiased',
  'visible', 'invisible', 'clearfix', 'w-full', 'h-full',
])

/**
 * Tells whether a class name only styles the element (Tailwind, Bootstrap
 * utilities and the like) and so says nothing about what the element is.
 *
 * @param name the class name
 */
export function isUtilityClass(name: unknown): boolean {
  const text = String(name || '')
  if (!text) return false
  // Variants and arbitrary values: hover:bg-x, md:flex, w-[10px], w-1/2
  if (/[:[\]/!]/.test(text)) return true
  return UTILITY_WORDS.has(text) || UTILITY_CLASS.test(text)
}

/**
 * Tells whether a class name is a good hook for a selector.
 *
 * @param name the class name
 */
export function isStableClass(name: unknown): boolean {
  return !isUtilityClass(name) && !isDynamicValue(name)
}

const valuesIn = (locator: string, builder: string): string[] => {
  const body = locator.replace(/^[A-Za-z]+=/, '')
  if (builder === 'id' || builder === 'name') return [body]
  if (builder === 'linkText') return []
  const values: string[] = []
  // #id, .class, outside quoted values
  const unquoted = body.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""')
  for (const match of unquoted.matchAll(/[#.]((?:\\.|[A-Za-z0-9_-])+)/g)) values.push(match[1].replace(/\\(.)/g, '$1'))
  // [attr="value"], @attr='value' for attributes that name the element;
  // visible text such as a placeholder may hold numbers on purpose
  const named = /(?:^|[[@\s])(id|name|for|class|data-[-A-Za-z0-9_]+)\s*=\s*(["'])(.*?)\2/g
  for (const match of body.matchAll(named)) values.push(match[3])
  return values
}

const classesIn = (locator: string): string[] => {
  if (!/^css=/.test(locator)) return []
  return Array.from(locator.slice(4).matchAll(/\.((?:\\.|[A-Za-z0-9_-])+)/g), match => match[1].replace(/\\(.)/g, '$1'))
}

const countPositions = (locator: string) => {
  const css = (locator.match(/:nth-(child|of-type|last-child|last-of-type)\(/g) || []).length
  const xpath = /^xpath=/.test(locator) ? (locator.match(/\[\d+\]/g) || []).length : 0
  return css + xpath
}

/**
 * Scores a locator: higher means more likely to keep working when the page
 * changes.
 *
 * @param locator the locator, e.g. `id=email`
 * @param builder the name of the builder that made it, e.g. `id`
 * @param options.matches how many elements the locator finds, when known
 * @param options.isDynamic tells whether a value is generated; defaults to
 * isDynamicValue, the page can add checks such as numbered series
 */
export function scoreLocator(
  locator: unknown,
  builder: string,
  { matches, isDynamic = isDynamicValue }: ScoreOptions = {}
): number {
  const text = String(locator || '')
  let score = builder in BASE_SCORES ? BASE_SCORES[builder] : DEFAULT_SCORE
  if (builder !== 'xpath:innerText' && valuesIn(text, builder).some(value => isDynamic(value))) score -= DYNAMIC_PENALTY
  if (typeof matches === 'number' && matches > 1) score -= NOT_UNIQUE_PENALTY
  score -= countPositions(text) * POSITION_PENALTY
  score -= classesIn(text).filter(isUtilityClass).length * UTILITY_CLASS_PENALTY
  if (ANONYMOUS_CHECKED.includes(builder) && !/[#.[]/.test(text.replace(/^[A-Za-z]+=/, '').replace(/\[\d+\]/g, ''))) {
    score -= ANONYMOUS_PENALTY
  }
  return score
}

/**
 * Orders locators from most to least stable. Locators that score the same
 * keep their order.
 *
 * @param locators `[locator, builder]` pairs
 * @param options.countMatches optional, returns how many elements a locator
 * finds
 * @param options.isDynamic optional, tells whether a value is generated
 * @returns the pairs, reordered
 */
export function rankLocators<T extends [locator: string, builder: string]>(
  locators: T[],
  { countMatches, isDynamic }: RankOptions = {}
): T[] {
  return locators
    .map((pair, index) => {
      const matches = countMatches ? countMatches(pair[0]) : undefined
      return { pair, index, score: scoreLocator(pair[0], pair[1], { matches, isDynamic }) }
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(entry => entry.pair)
}

/**
 * Shortens a path of steps from an anchor (an element with a fixed id, or the
 * top of the page) down to the target. Steps with nothing to identify them,
 * like a bare `div`, are left out, so
 * `#mainModal > div > section.contentWrapper > div > div > div.buttonArea > button.acceptButton`
 * becomes `#mainModal section.contentWrapper div.buttonArea > button.acceptButton`.
 * When that finds more than the target, the left-out steps are put back with
 * their position, nearest the target first, until only the target is found.
 *
 * @param steps from the anchor down to the target, each
 * `{ named, position, css, xpath: { tag, predicates } }`; position is the
 * element's index among same-tag siblings, or null when it is the only one
 * @param render renderCssPath or renderXPath
 * @param isUnique tells whether a rendered selector finds only the target
 * @returns the selector, or null when none is unique
 */
export function compactPath(
  steps: PathStep[],
  render: PathRenderer,
  isUnique: (selector: string) => boolean
): string | null {
  const last = steps.length - 1
  if (last < 0) return null
  const keep = steps.map((step, i) => i === last || Boolean(step.named))
  const positioned = new Set<number>()
  let selector = render(steps, keep, positioned)
  if (isUnique(selector)) return selector
  for (let i = last; i >= 0; i--) {
    const changed = !keep[i] || (steps[i].position && !positioned.has(i))
    keep[i] = true
    if (steps[i].position) positioned.add(i)
    if (!changed) continue
    selector = render(steps, keep, positioned)
    if (isUnique(selector)) return selector
  }
  return null
}

const keptIndexes = (keep: boolean[]) =>
  keep.reduce<number[]>((list, kept, i) => (kept ? [...list, i] : list), [])

/**
 * Renders path steps as a CSS selector: `>` between steps that are parent and
 * child, a space where steps were left out.
 */
export const renderCssPath: PathRenderer = (steps, keep, positioned) => {
  let previous = -1
  return keptIndexes(keep)
    .map(i => {
      const step = steps[i]
      const text = step.css + (positioned.has(i) ? `:nth-of-type(${step.position})` : '')
      const joined = previous < 0 ? text : (i === previous + 1 ? ' > ' : ' ') + text
      previous = i
      return joined
    })
    .join('')
}

/**
 * Renders path steps as an XPath: `/` between steps that are parent and
 * child, `//` where steps were left out.
 */
export const renderXPath: PathRenderer = (steps, keep, positioned) => {
  let previous = -1
  return keptIndexes(keep)
    .map(i => {
      const step = steps[i]
      const text = step.xpath.tag + (positioned.has(i) ? `[${step.position}]` : '') + step.xpath.predicates
      const joined = (previous >= 0 && i === previous + 1 ? '/' : '//') + text
      previous = i
      return joined
    })
    .join('')
}
