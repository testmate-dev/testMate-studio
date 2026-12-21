/*
 * Copyright 2005 Shinya Kasatani
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * Derived from Selenium IDE (https://github.com/SeleniumHQ/selenium-ide),
 * packages/side-recorder/src/content/locator-builders.js.
 * The original code is copyright its Selenium IDE authors, as stated
 * above. Changes and new code are copyright 2026 testMate. Both are
 * licensed under the Apache License, Version 2.0.
 */

import findElement from '../third-party/find-element'
import { parse_locator } from './utils'
import finder from '@medv/finder'
import {
  TEST_ATTRIBUTES,
  STABLE_ATTRIBUTES,
  isDynamicValue,
  isStableClass,
  rankLocators,
  compactPath,
  renderCssPath,
  renderXPath,
} from '../common/selector-stability'
import type { PathStep } from '../common/selector-stability'

/** A locator and the name of the builder that made it. */
export type BuiltLocator = [locator: string, builder: string]

/** Makes one kind of locator for an element, or null when it can't. */
export type LocatorBuilder = ((
  this: LocatorBuilders,
  e: Element,
  contextNode?: Node | null
) => string | null) & {
  /** tells whether an element found by the locator stands for the target */
  match?: (e: Element, found: Element | null) => boolean
}

/** A step of a path, as the builders work with it. */
interface BuilderPathStep extends PathStep {
  /** strong enough to start a path from */
  anchor: boolean
  element?: Element
}

/**
 * Remembers page-wide lookups during one buildAll call. Without it each
 * builder rescanned the page for every id, class and ancestor, which blocked
 * the browser for over a second per click on large pages (Penpot).
 */
interface PageCache {
  /** id -> how many elements have it */
  idCounts: Map<string, number> | null
  /** id or name with its numbers blanked -> how many elements have one like it */
  shapeCounts: Map<string, number> | null
  /** value -> isGeneratedValue */
  generated: Map<string, boolean>
  /** class -> how many elements have it */
  classCounts: Map<string, number>
  /** whether the classes of a path have been counted in one pass */
  allClassesCounted: boolean
  /** element -> pathSteps */
  pathSteps: Map<Element, BuilderPathStep[]>
  /** type + selector -> the only node found, or null */
  singleMatch: Map<string, Node | null>
}

function newPageCache(): PageCache {
  return {
    idCounts: null,
    shapeCounts: null,
    generated: new Map(),
    classCounts: new Map(),
    allClassesCounted: false,
    pathSteps: new Map(),
    singleMatch: new Map(),
  }
}

// The page cache of the event being recorded. Building the clicked element's
// locators and then its container's in one event shares the page-wide
// lookups; the page cannot change while the recorder's handler runs.
let eventCache: PageCache | null = null

/**
 * Forgets the page-wide lookups. Called when the recorder starts handling an
 * event, and in a microtask after they are first used, so they never outlive
 * a change to the page.
 */
export function resetPageCache(): void {
  eventCache = null
}

function currentPageCache(): PageCache {
  if (!eventCache) {
    eventCache = newPageCache()
    queueMicrotask(resetPageCache)
  }
  return eventCache
}

// Each buildAll result -> the element it was built for
const builtElements = new WeakMap<object, Element>()

/**
 * Returns the element a buildAll result was built for, so the element does
 * not have to be found again from its locators.
 *
 * @param locators a buildAll result (anything else gives undefined)
 */
export function elementFor(locators: unknown): Element | undefined {
  return locators && typeof locators === 'object' ? builtElements.get(locators) : undefined
}

/** A page cache whose page-wide counts have been taken. */
type CountedPageCache = PageCache & {
  idCounts: Map<string, number>
  shapeCounts: Map<string, number>
}

// Blanks the numbers so row3 and row12 look the same
const numberShape = (text: string) => text.replace(/\d+/g, '\0')

/**
 * Reads a DOM property that only some elements have, such as `name` or
 * `type`, when it holds text.
 */
const textProperty = (element: Element, property: string): string | undefined => {
  const value = (element as unknown as Record<string, unknown>)[property]
  return typeof value === 'string' ? value : undefined
}

// Hooks that name an element well enough to start a path from, when unique
const ANCHOR_ATTRIBUTES = [...TEST_ATTRIBUTES, 'name', 'aria-label']
// Weaker hooks, used after classes; the last group only for the target
const WEAK_ATTRIBUTES = ['role']
const TARGET_ATTRIBUTES = ['for', 'placeholder', 'title', 'alt', 'type']
// Elements whose visible text names them, for XPath
const TEXT_TAGS = /^(A|BUTTON|LABEL|OPTION|SUMMARY|LEGEND|TH|TD|LI|SPAN|H[1-6])$/
const MAX_TEXT_LENGTH = 50

const normalizedText = (element: Element) =>
  String(element.textContent || '').replace(/\s+/g, ' ').trim()

function cssIdent(window: Window, value: string) {
  // CSS isn't on the Window type, and may be missing (jsdom)
  const css = (window as Window & { CSS?: { escape?: (value: string) => string } }).CSS
  return css && css.escape
    ? css.escape(value)
    : String(value).replace(/([^A-Za-z0-9_-])/g, '\\$1')
}

/**
 * Escapes a value for use inside a double-quoted CSS attribute selector.
 */
function cssString(value: string) {
  return String(value).replace(/["\\]/g, '\\$&').replace(/\n/g, '\\a ')
}

const XHTML_NAMESPACE = 'http://www.w3.org/1999/xhtml'

export default class LocatorBuilders {
  window: Window
  cache: PageCache | null = null
  // A locator already known to find its element first, so checking it again
  // can be skipped; see positionXPath
  knownMatch: { element: Element; locator: string } | null = null

  // Order listed dictates priority, e.g. the 1st listed is top priority
  static order: string[] = []
  static builderMap: Record<string, LocatorBuilder> = {}
  static _preferredOrder: string[] = []
  // NOTE: for some reasons we does not use this part
  // classObservable(LocatorBuilders);

  constructor(window: Window) {
    this.window = window
  }

  detach() {}

  buildWith(name: string, e: Element, opt_contextNode?: Node | null): string | null {
    return LocatorBuilders.builderMap[name].call(this, e, opt_contextNode)
  }

  elementEquals(name: string, e: Element, locator: string): boolean {
    let fe = this.findElement(locator)
    //TODO: add match function to the ui locator builder, note the inverted parameters
    const builder = LocatorBuilders.builderMap[name]
    return e == fe || !!(builder && builder.match && builder.match(e, fe))
  }

  build(e: Element): string {
    let locators = this.buildAll(e)
    if (locators.length > 0) {
      return locators[0][0]
    } else {
      return 'LOCATOR_DETECTION_FAILED'
    }
  }

  buildAll(el: Element): BuiltLocator[] {
    return this.withPageCache(() => {
      const locators = this.buildAllUncached(el)
      builtElements.set(locators, el)
      return locators
    })
  }

  /**
   * Builds the first of the given strategies that finds the element, without
   * running the others.
   *
   * @param el the element
   * @param strategies builder names, in the order to try them
   * @returns the locator and its strategy, or null when none finds it
   */
  buildFirst(el: Element, strategies: string[]): BuiltLocator | null {
    return this.withPageCache(() => {
      for (const name of strategies) {
        try {
          const locator = this.buildWith(name, el)
          if (locator && this.findsElement(String(locator), el)) return [String(locator), name]
        } catch (e) {
          // a builder that fails is skipped, as in buildAll
        }
      }
      return null
    })
  }

  /**
   * Tells whether a locator's first match is the element, which is what a
   * built locator has to do to be kept.
   */
  findsElement(locator: string, el: Element): boolean {
    const known = this.knownMatch
    if (known && known.element === el && known.locator === locator) return true
    return this.findElement(locator) == el
  }

  // Page-wide lookups are shared by the builders of one event; see eventCache
  withPageCache<T>(build: () => T): T {
    const ownsCache = !this.cache
    if (ownsCache) this.cache = currentPageCache()
    try {
      return build()
    } finally {
      if (ownsCache) this.cache = null
    }
  }

  /**
   * Counts every id, and every id or name shape, in one pass over the page.
   */
  pageCounts(): CountedPageCache {
    const cache = this.cache || newPageCache()
    if (!cache.idCounts || !cache.shapeCounts) {
      const idCounts = new Map<string, number>()
      const shapeCounts = new Map<string, number>()
      const add = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) || 0) + 1)
      for (const element of this.window.document.querySelectorAll('[id],[name]')) {
        const id = element.getAttribute('id')
        const name = element.getAttribute('name')
        if (id) add(idCounts, id)
        const idShape = id && /\d/.test(id) ? numberShape(id) : null
        const nameShape = name && /\d/.test(name) ? numberShape(name) : null
        if (idShape) add(shapeCounts, idShape)
        // An element counts once even if its id and name look alike
        if (nameShape && nameShape !== idShape) add(shapeCounts, nameShape)
      }
      cache.idCounts = idCounts
      cache.shapeCounts = shapeCounts
    }
    return cache as CountedPageCache
  }

  buildAllUncached(el: Element): BuiltLocator[] {
    let locator: string | null
    let locators: BuiltLocator[] = []
    for (let i = 0; i < LocatorBuilders.order.length; i++) {
      let finderName = LocatorBuilders.order[i]
      try {
        locator = this.buildWith(finderName, el)
        if (locator) {
          locator = String(locator)
          //Samit: The following is a quickfix for above commented code to stop exceptions on almost every locator builder
          //TODO: the builderName should NOT be used as a strategy name, create a feature to allow locatorBuilders to specify this kind of behaviour
          //TODO: Useful if a builder wants to capture a different element like a parent. Use the this.elementEquals
          if (this.findsElement(locator, el)) {
            locators.push([locator, finderName])
          }
        }
      } catch (e) {
        // TODO ignore the buggy locator builder for now
        //this.log.debug("locator exception: " + e);
      }
    }
    // Every locator found the element; put the most stable one first
    return rankLocators(locators, {
      countMatches: locator => this.countMatches(locator),
      isDynamic: value => this.isGeneratedValue(value),
    })
  }

  /**
   * Tells whether an id, name or class value is generated or numbered. Besides
   * the patterns in isDynamicValue, a value counts as numbered when the page has
   * at least three ids or names that differ from it only in their numbers, like
   * the fields of a table: row3, row4, row5.
   *
   * @param value the value to check
   */
  isGeneratedValue(value: unknown): boolean {
    const text = String(value || '')
    const generated = this.cache && this.cache.generated
    const known = generated && generated.get(text)
    if (known !== undefined && known !== null) return known
    const result =
      isDynamicValue(text) ||
      (/\d/.test(text) && (this.pageCounts().shapeCounts.get(numberShape(text)) || 0) >= 3)
    if (generated) generated.set(text, result)
    return result
  }

  /**
   * Returns the element's id when it is fixed and unique, so it can anchor a
   * path.
   */
  anchorId(element: Element): string | null {
    const id = element.getAttribute && element.getAttribute('id')
    if (!id || this.isGeneratedValue(id)) return null
    return this.pageCounts().idCounts.get(id) === 1 ? id : null
  }

  /**
   * Counts the elements with a class, once per buildAll call.
   */
  classCount(name: string, element?: Element): number {
    const cache = this.cache
    const counts = cache && cache.classCounts
    const known = counts && counts.get(name)
    if (known !== undefined && known !== null) return known
    const document = this.window.document
    // Quirks-mode pages match class names ignoring case, so they are counted
    // one by one as getElementsByClassName sees them
    if (cache && element && !cache.allClassesCounted && document.compatMode !== 'BackCompat') {
      // A path asks about every class of the element and its ancestors. On
      // pages with hashed class names (Penpot) a search per class meant
      // dozens of searches of the page per click, so those classes are all
      // counted in one pass instead.
      const wanted = new Map<string, number>()
      for (let node: Element | null = element; node; node = node.parentElement) {
        for (let i = 0; i < node.classList.length; i++) wanted.set(node.classList[i], 0)
      }
      const elements = document.getElementsByTagName('*')
      for (let i = 0; i < elements.length; i++) {
        const classes = elements[i].classList
        for (let j = 0; j < classes.length; j++) {
          const count = wanted.get(classes[j])
          if (count !== undefined) wanted.set(classes[j], count + 1)
        }
      }
      wanted.forEach((count, value) => cache.classCounts.set(value, count))
      cache.allClassesCounted = true
      const counted = cache.classCounts.get(name)
      if (counted !== undefined) return counted
    }
    const count = document.getElementsByClassName(name).length
    if (counts) counts.set(name, count)
    return count
  }


  /**
   * Returns the element's position among siblings with the same tag, or null
   * when it is the only one.
   */
  tagPosition(element: Element): number | null {
    const parent = element.parentElement
    if (!parent) return null
    const sameTag = Array.from(parent.children).filter(child => child.nodeName === element.nodeName)
    return sameTag.length > 1 ? sameTag.indexOf(element) + 1 : null
  }

  /**
   * Describes one element of a path: how CSS and XPath name it, whether that
   * name says anything (a bare div does not), whether it is strong enough to
   * start a path from, and its position among siblings with the same tag.
   */
  pathStep(element: Element, isTarget: boolean): BuilderPathStep {
    const tag = element.nodeName.toLowerCase()
    const position = this.tagPosition(element)
    const step = (css: string, predicates: string, anchor = false): BuilderPathStep => ({
      named: true,
      anchor,
      position,
      css,
      xpath: { tag, predicates },
    })
    const attributeStep = (attr: string, anchor: boolean) => {
      const value = element.getAttribute(attr)
      if (!value || this.isGeneratedValue(value)) return null
      // type only tells inputs apart: input[type="email"], not button[type="button"]
      if (attr === 'type' && (element.nodeName !== 'INPUT' || /^text$/i.test(value))) return null
      return step(
        `${tag}[${attr}="${cssString(value)}"]`,
        `[@${attr}=${this.attributeValue(value)}]`,
        anchor
      )
    }
    const firstOf = (attrs: string[], anchor: boolean) => {
      for (const attr of attrs) {
        const found = attributeStep(attr, anchor)
        if (found) return found
      }
      return null
    }

    const id = this.anchorId(element)
    if (id) return step('#' + cssIdent(this.window, id), `[@id=${this.attributeValue(id)}]`, true)
    const strong = firstOf(ANCHOR_ATTRIBUTES, true)
    if (strong) return strong
    // The rarest fixed class says the most about the element
    const classes = Array.from(element.classList || [])
      .filter(name => isStableClass(name) && !this.isGeneratedValue(name))
      .map(name => ({ name, count: this.classCount(name, element) }))
      .sort((a, b) => a.count - b.count)
    if (classes.length) {
      const name = classes[0].name
      return step(
        `${tag}.${cssIdent(this.window, name)}`,
        // short form; findsOnly checks it can't also match a longer class name here
        `[contains(@class,${this.attributeValue(name)})]`
      )
    }
    const weak = firstOf(
      isTarget ? [...WEAK_ATTRIBUTES, ...TARGET_ATTRIBUTES] : WEAK_ATTRIBUTES,
      false
    )
    if (weak) return weak
    const bare: BuilderPathStep = {
      named: false,
      anchor: false,
      position,
      css: tag,
      xpath: { tag, predicates: '' },
    }
    // XPath can name a bare button, link or label by its text
    const text = isTarget && TEXT_TAGS.test(element.nodeName) ? normalizedText(element) : ''
    if (text && text.length <= MAX_TEXT_LENGTH) {
      bare.xpath = { tag, predicates: `[normalize-space()=${this.attributeValue(text)}]` }
    }
    return bare
  }

  /**
   * Returns the steps from the nearest ancestor that can anchor a path (a
   * fixed id, test id, name or aria-label that only it has), or from the top of
   * the page, down to the element.
   */
  pathSteps(e: Element): BuilderPathStep[] {
    const cached = this.cache && this.cache.pathSteps.get(e)
    if (cached) return cached.slice()
    const document = this.window.document
    const isAnchor = (step: BuilderPathStep) =>
      step.anchor && this.singleMatch('css', step.css) === step.element
    const steps = [this.pathStep(e, true)]
    steps[0].element = e
    let current = steps[0].anchor && isAnchor(steps[0]) ? null : e.parentElement
    while (current && current !== document.body && current !== document.documentElement) {
      const step = this.pathStep(current, false)
      step.element = current
      steps.unshift(step)
      if (isAnchor(step)) break
      current = current.parentElement
    }
    if (this.cache) this.cache.pathSteps.set(e, steps)
    return steps.slice()
  }

  /**
   * Returns the only node a CSS selector or XPath finds, or null when it
   * finds none or several. Remembered for the rest of the buildAll call.
   */
  singleMatch(type: 'css' | 'xpath', selector: string): Node | null {
    const key = type + '\0' + selector
    const cache = this.cache && this.cache.singleMatch
    if (cache && cache.has(key)) return cache.get(key) ?? null
    let match: Node | null = null
    try {
      const document = this.window.document
      if (type === 'css') {
        const found = document.querySelectorAll(selector)
        if (found.length === 1) match = found[0]
      } else {
        const found = document.evaluate(
          selector,
          document,
          null,
          XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
          null
        )
        if (found.snapshotLength === 1) match = found.snapshotItem(0)
      }
    } catch (error) {
      // an invalid selector finds nothing
    }
    if (cache) cache.set(key, match)
    return match
  }

  /**
   * Tells whether a CSS selector or XPath finds the element and nothing else.
   */
  findsOnly(e: Element, type: 'css' | 'xpath', selector: string): boolean {
    return this.singleMatch(type, selector) === e
  }

  /**
   * Counts how many elements a locator finds, or returns undefined when that
   * can't be told cheaply (xpath and link text).
   *
   * @param loc the locator, with its strategy prefix
   */
  countMatches(loc: string): number | undefined {
    try {
      const locator = parse_locator(loc)
      const document = this.window.document
      if (locator.type === 'css') return document.querySelectorAll(locator.string).length
      if (locator.type === 'name') return document.getElementsByName(locator.string).length
      if (locator.type === 'id') {
        return document.querySelectorAll(`[id="${cssString(locator.string)}"]`).length
      }
    } catch (error) {
      // an invalid selector is left unscored
    }
    return undefined
  }

  findElement(loc: string): Element | null {
    try {
      const locator = parse_locator(loc)
      // The bundled library walks every element of the page before each XPath
      // lookup, which made recording on large pages (Penpot, Figma-like apps)
      // block the browser. The browser's own evaluate is enough for unprefixed
      // XPaths; prefixed ones (x: for XHTML) still go through the library.
      if (
        locator.type === 'xpath' &&
        !/(^|[/[(@])[A-Za-z_][\w.-]*:[A-Za-z_*]/.test(locator.string)
      ) {
        const document = this.window.document
        // Compared with elements only, so a text or attribute node never matches
        return document.evaluate(
          locator.string,
          document,
          null,
          XPathResult.FIRST_ORDERED_NODE_TYPE,
          null
        ).singleNodeValue as Element | null
      }
      return findElement({ [locator.type]: locator.string }, this.window.document)
    } catch (error) {
      //this.log.debug("findElement failed: " + error + ", locator=" + locator);
      return null
    }
  }

  /*
   * Class methods
   */

  static add(name: string, finder: LocatorBuilder) {
    this.order.push(name)
    this.builderMap[name] = finder
    this._orderChanged()
  }

  /**
   * Call when the order or preferred order changes
   */
  static _orderChanged() {
    let changed = this._ensureAllPresent(this.order, this._preferredOrder)
    this._sortByRefOrder(this.order, this._preferredOrder)
    if (changed) {
      // NOTE: for some reasons we does not use this part
      // this.notify('preferredOrderChanged', this._preferredOrder);
    }
  }

  /**
   * Set the preferred order of the locator builders
   *
   * @param preferredOrder can be an array or a comma separated string of names
   */
  static setPreferredOrder(preferredOrder: string | string[]) {
    if (typeof preferredOrder === 'string') {
      this._preferredOrder = preferredOrder.split(',')
    } else {
      this._preferredOrder = preferredOrder
    }
    this._orderChanged()
  }

  /**
   * Returns the locator builders preferred order as an array
   */
  static getPreferredOrder(): string[] {
    return this._preferredOrder
  }

  /**
   * Sorts arrayToSort in the order of elements in sortOrderReference
   * @param arrayToSort
   * @param sortOrderReference
   */
  static _sortByRefOrder(arrayToSort: string[], sortOrderReference: string[]) {
    let raLen = sortOrderReference.length
    arrayToSort.sort(function (a, b) {
      let ai = sortOrderReference.indexOf(a)
      let bi = sortOrderReference.indexOf(b)
      return (ai > -1 ? ai : raLen) - (bi > -1 ? bi : raLen)
    })
  }

  /**
   * Function to add to the bottom of destArray elements from source array that do not exist in destArray
   * @param sourceArray
   * @param destArray
   */
  static _ensureAllPresent(sourceArray: string[], destArray: string[]): boolean {
    let changed = false
    sourceArray.forEach(function (e) {
      if (destArray.indexOf(e) == -1) {
        destArray.push(e)
        changed = true
      }
    })
    return changed
  }

  /*
   * Utility function: Encode XPath attribute value.
   */
  attributeValue(value: string): string {
    if (value.indexOf("'") < 0) {
      return "'" + value + "'"
    } else if (value.indexOf('"') < 0) {
      return '"' + value + '"'
    } else {
      let result = 'concat('
      let part = ''
      let didReachEndOfValue = false
      while (!didReachEndOfValue) {
        let apos = value.indexOf("'")
        let quot = value.indexOf('"')
        if (apos < 0) {
          result += "'" + value + "'"
          didReachEndOfValue = true
          break
        } else if (quot < 0) {
          result += '"' + value + '"'
          didReachEndOfValue = true
          break
        } else if (quot < apos) {
          part = value.substring(0, apos)
          result += "'" + part + "'"
          value = value.substring(part.length)
        } else {
          part = value.substring(0, quot)
          result += '"' + part + '"'
          value = value.substring(part.length)
        }
        result += ','
      }
      result += ')'
      return result
    }
  }

  xpathHtmlElement(name: string): string {
    if (this.window.document.contentType == 'application/xhtml+xml') {
      // "x:" prefix is required when testing XHTML pages
      return 'x:' + name
    } else {
      return name
    }
  }

  relativeXPathFromParent(current: Node): string {
    let index = this.getNodeNbr(current)
    let currentPath = '/' + this.xpathHtmlElement(current.nodeName.toLowerCase())
    if (index > 0) {
      currentPath += '[' + (index + 1) + ']'
    }
    return currentPath
  }

  getNodeNbr(current: Node): number {
    if (!current.parentNode) return -1
    let childNodes = current.parentNode.childNodes
    let total = 0
    let index = -1
    for (let i = 0; i < childNodes.length; i++) {
      let child = childNodes[i]
      if (child.nodeName == current.nodeName) {
        if (child == current) {
          index = total
        }
        total++
      }
    }
    return index
  }

  /**
   * Builds the xpath:position locator by evaluating each candidate path; see
   * positionXPath, which gives the same result without the page searches.
   */
  positionXPathByEvaluate(e: Element, opt_contextNode?: Node | null): string | null {
    let path = ''
    let current: Node | null = e
    while (current != null && current != opt_contextNode) {
      let currentPath
      if (current.parentNode != null) {
        currentPath = this.relativeXPathFromParent(current)
      } else {
        currentPath = '/' + this.xpathHtmlElement(current.nodeName.toLowerCase())
      }
      path = currentPath + path
      let locator = '/' + path
      // findElement needs the strategy prefix; without it this never matched
      if (e == this.findElement('xpath=' + locator)) {
        return 'xpath=' + locator
      }
      current = current.parentNode
    }
    return null
  }

  /**
   * Builds the xpath:position locator without asking the browser to search
   * the page at each level. The builder wants the shortest path from an
   * ancestor down to the element, such as //div[3]/button, whose first match
   * in document order is the element. Evaluating every candidate path meant
   * one search of the whole page per level, which blocked Firefox on large
   * pages (Penpot) for seconds per click. Here the elements with the
   * element's tag are collected once and walked up together, applying the
   * same rules as the browser: a step matches HTML elements only, by name,
   * and tag[n] means the n-th child of that name.
   *
   * @returns the locator, null when no path finds the element first (as
   * the evaluated version returns), or undefined when the page is one this
   * does not model, so the evaluated version should run instead
   */
  positionXPath(e: Element): string | null | undefined {
    const document = this.window.document
    // XHTML pages need the x: prefix, which the bundled library evaluates
    if (document.contentType == 'application/xhtml+xml') return undefined
    const levels: Element[] = []
    for (let node: Element | null = e; node; node = node.parentElement) levels.push(node)
    if (levels[levels.length - 1] !== document.documentElement) return undefined
    // A prefixed name (o:p) would be parsed as a namespace prefix
    if (levels.some(node => node.nodeName.includes(':'))) return undefined

    const indexes = new Map<Element, number>()
    const indexOf = (node: Element) => {
      let index = indexes.get(node)
      if (index === undefined) {
        index = this.getNodeNbr(node)
        indexes.set(node, index)
      }
      return index
    }
    // Unprefixed XPath name tests match only HTML elements in an HTML page
    const matches = (node: Element | null, level: Element) =>
      !!node &&
      node.namespaceURI === XHTML_NAMESPACE &&
      node.nodeName === level.nodeName &&
      (indexOf(level) <= 0 || indexOf(node) === indexOf(level))

    // Paths that reach an element no step can match (an SVG element) find
    // nothing, so only the levels below it can be used
    let usable = 0
    while (usable < levels.length && levels[usable].namespaceURI === XHTML_NAMESPACE) usable++
    if (usable === 0) return null

    // A path of n levels finds an element when the element and its n - 1
    // nearest ancestors match those levels. Only elements before the target
    // in document order can be found before it, so the path needs one level
    // more than any of them matches.
    let length = 1
    const sameTag = document.getElementsByTagName(e.nodeName.toLowerCase())
    for (let i = 0; i < sameTag.length; i++) {
      const node = sameTag[i]
      if (node === e) break
      let matched = 0
      for (let current: Element | null = node; matched < usable && matches(current, levels[matched]); matched++) {
        current = current!.parentElement
      }
      if (matched >= usable) return null
      if (matched + 1 > length) length = matched + 1
    }
    let path = ''
    for (let level = 0; level < length; level++) path = this.relativeXPathFromParent(levels[level]) + path
    const locator = 'xpath=/' + path
    // Evaluating a long //div/div/... path again took Firefox up to a
    // second; this has just shown its first match is the element
    this.knownMatch = { element: e, locator }
    return locator
  }

  preciseXPath(xpath: string, e: Element): string {
    //only create more precise xpath if needed
    // findElement needs the strategy prefix; without it every xpath got (...)[1]
    if (this.findElement('xpath=' + xpath) != e) {
      let result = e.ownerDocument.evaluate(
        xpath,
        e.ownerDocument,
        null,
        XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
        null
      )
      //skip first element (result:0 xpath index:1)
      for (let i = 0, len = result.snapshotLength; i < len; i++) {
        let newPath = 'xpath=(' + xpath + ')[' + (i + 1) + ']'
        if (this.findElement(newPath) == e) {
          return newPath
        }
      }
    }
    return 'xpath=' + xpath
  }
}

/*
 * ===== builders =====
 */

// order listed dictates priority
// e.g., 1st listed is top priority

LocatorBuilders.add('css:data-attr', function cssDataAttr(e) {
  for (const attr of TEST_ATTRIBUTES) {
    const value = e.getAttribute(attr)
    if (value) {
      return `css=*[${attr}="${cssString(value)}"]`
    }
  }
  return null
})

LocatorBuilders.add('id', function id(e) {
  if (e.id) {
    return 'id=' + e.id
  }
  return null
})

LocatorBuilders.add('linkText', function linkText(e) {
  if (e.nodeName == 'A') {
    let text = e.textContent || ''
    if (!text.match(/^\s*$/)) {
      return 'linkText=' + text.replace(/\xA0/g, ' ').replace(/^\s*(.*?)\s*$/, '$1')
    }
  }
  return null
})

LocatorBuilders.add('name', function name(e) {
  const name = textProperty(e, 'name')
  if (name) {
    return 'name=' + name
  }
  return null
})

// A radio button or checkbox by its group and value, e.g. one answer of
// several sharing a name
LocatorBuilders.add('css:name-value', function cssNameValue(e) {
  if (e.nodeName != 'INPUT' || !/^(radio|checkbox)$/i.test(textProperty(e, 'type') || '')) {
    return null
  }
  const name = e.getAttribute('name')
  const value = e.getAttribute('value')
  if (!name || value == null || this.isGeneratedValue(name) || this.isGeneratedValue(value)) {
    return null
  }
  return `css=input[name="${cssString(name)}"][value="${cssString(value)}"]`
})

LocatorBuilders.add('css:label-for', function cssLabelFor(e) {
  const target = e.nodeName == 'LABEL' && e.getAttribute('for')
  if (!target) return null
  return `css=label[for="${cssString(target)}"]`
})

LocatorBuilders.add('css:aria-label', function cssAriaLabel(e) {
  const label = e.getAttribute('aria-label')
  if (!label || this.isGeneratedValue(label)) return null
  return `css=${e.nodeName.toLowerCase()}[aria-label="${cssString(label)}"]`
})

LocatorBuilders.add('css:placeholder', function cssPlaceholder(e) {
  if (!/^(INPUT|TEXTAREA)$/.test(e.nodeName)) return null
  const placeholder = e.getAttribute('placeholder')
  if (!placeholder) return null
  return `css=${e.nodeName.toLowerCase()}[placeholder="${cssString(placeholder)}"]`
})

// A short CSS path from the nearest fixed id, leaving out steps with nothing
// to identify them
LocatorBuilders.add('css:path', function cssPath(e) {
  const selector = compactPath(this.pathSteps(e), renderCssPath, css =>
    this.findsOnly(e, 'css', css)
  )
  return selector ? 'css=' + selector : null
})

// Builds a short CSS path, skipping ids and classes that are generated or
// only style the element, so the selector survives restyling and rebuilds
LocatorBuilders.add('css:finder', function cssFinder(e) {
  return (
    'css=' +
    finder(e, {
      idName: name => !this.isGeneratedValue(name),
      className: name => isStableClass(name) && !this.isGeneratedValue(name),
      attr: (name, value) => STABLE_ATTRIBUTES.includes(name) && !this.isGeneratedValue(value),
    })
  )
})

LocatorBuilders.add('xpath:link', function xpathLink(e) {
  if (e.nodeName == 'A') {
    let text = e.textContent || ''
    if (!text.match(/^\s*$/)) {
      return this.preciseXPath(
        '//' +
          this.xpathHtmlElement('a') +
          "[contains(text(),'" +
          text.replace(/^\s+/, '').replace(/\s+$/, '') +
          "')]",
        e
      )
    }
  }
  return null
})

LocatorBuilders.add('xpath:img', function xpathImg(e) {
  if (e.nodeName == 'IMG') {
    const img = e as HTMLImageElement
    if (img.alt != '') {
      return this.preciseXPath(
        '//' + this.xpathHtmlElement('img') + '[@alt=' + this.attributeValue(img.alt) + ']',
        e
      )
    } else if (img.title != '') {
      return this.preciseXPath(
        '//' + this.xpathHtmlElement('img') + '[@title=' + this.attributeValue(img.title) + ']',
        e
      )
    } else if (img.src != '') {
      return this.preciseXPath(
        '//' +
          this.xpathHtmlElement('img') +
          '[contains(@src,' +
          this.attributeValue(img.src) +
          ')]',
        e
      )
    }
  }
  return null
})

LocatorBuilders.add('xpath:attributes', function xpathAttr(e) {
  const PREFERRED_ATTRIBUTES = ['id', 'name', 'value', 'type', 'action', 'onclick']
  let i = 0

  const attributesXPath = (name: string, attNames: string[], attributes: Record<string, string>) => {
    let locator = '//' + this.xpathHtmlElement(name) + '['
    for (i = 0; i < attNames.length; i++) {
      if (i > 0) {
        locator += ' and '
      }
      let attName = attNames[i]
      locator += '@' + attName + '=' + this.attributeValue(attributes[attName])
    }
    locator += ']'
    return this.preciseXPath(locator, e)
  }

  if (e.attributes) {
    let atts = e.attributes
    let attsMap: Record<string, string> = {}
    for (i = 0; i < atts.length; i++) {
      let att = atts[i]
      attsMap[att.name] = att.value
    }
    let names: string[] = []
    // try preferred attributes
    for (i = 0; i < PREFERRED_ATTRIBUTES.length; i++) {
      let name = PREFERRED_ATTRIBUTES[i]
      if (attsMap[name] != null) {
        names.push(name)
        let locator = attributesXPath(e.nodeName.toLowerCase(), names, attsMap)
        if (e == this.findElement(locator)) {
          return locator
        }
      }
    }
  }
  return null
})

// The XPath version of css:path
LocatorBuilders.add('xpath:path', function xpathPath(e) {
  const xpath = compactPath(this.pathSteps(e), renderXPath, path =>
    this.findsOnly(e, 'xpath', path)
  )
  return xpath ? 'xpath=' + xpath : null
})

// A table cell's element found through its row's text, e.g.
// //table[@id='orders']//tr[td[normalize-space()='Item 2']]/td[2]/input, so it
// keeps working when rows are added, removed or sorted
LocatorBuilders.add('xpath:row', function xpathRow(e) {
  const cell = e.closest && e.closest('td, th')
  const row = cell && cell.parentElement
  if (!cell || !row || row.nodeName !== 'TR') return null
  const table = row.closest('table')
  if (!table) return null
  const rows = Array.from(table.rows)
  const tablePath =
    compactPath(this.pathSteps(table), renderXPath, xpath =>
      this.findsOnly(table, 'xpath', xpath)
    ) || '//table'
  let inner = ''
  for (let current: Element | null = e; current && current !== cell; current = current.parentElement) {
    const position = this.tagPosition(current)
    inner = `/${current.nodeName.toLowerCase()}${position ? `[${position}]` : ''}` + inner
  }
  const cellPosition = this.tagPosition(cell)
  const cellStep = `${cell.nodeName.toLowerCase()}${cellPosition ? `[${cellPosition}]` : ''}`
  for (const keyCell of Array.from((row as HTMLTableRowElement).cells)) {
    if (keyCell === cell) continue
    const text = normalizedText(keyCell)
    if (!text || text.length > MAX_TEXT_LENGTH) continue
    const elsewhere = rows.some(
      other => other !== row && Array.from(other.cells).some(c => normalizedText(c) === text)
    )
    if (elsewhere) continue
    const key = `${keyCell.nodeName.toLowerCase()}[normalize-space()=${this.attributeValue(text)}]`
    const xpath = `${tablePath}//tr[${key}]/${cellStep}${inner}`
    if (this.findsOnly(e, 'xpath', xpath)) return 'xpath=' + xpath
  }
  return null
})

LocatorBuilders.add('xpath:idRelative', function xpathIdRelative(e) {
  let path = ''
  let current: Node | null = e
  while (current != null) {
    const parent: Node | null = current.parentNode
    if (parent != null) {
      path = this.relativeXPathFromParent(current) + path
      const parentId =
        1 == parent.nodeType // ELEMENT_NODE
          ? (parent as Element).getAttribute('id')
          : null
      if (parentId) {
        return this.preciseXPath(
          '//' +
            this.xpathHtmlElement(parent.nodeName.toLowerCase()) +
            '[@id=' +
            this.attributeValue(parentId) +
            ']' +
            path,
          e
        )
      }
    } else {
      return null
    }
    current = parent
  }
  return null
})

LocatorBuilders.add('xpath:href', function xpathHref(e) {
  const href = e.attributes && e.getAttribute('href')
  if (href !== null && href !== undefined) {
    if (href.search(/^http?:\/\//) >= 0) {
      return this.preciseXPath(
        '//' + this.xpathHtmlElement('a') + '[@href=' + this.attributeValue(href) + ']',
        e
      )
    } else {
      // use contains(), because in IE getAttribute("href") will return absolute path
      return this.preciseXPath(
        '//' + this.xpathHtmlElement('a') + '[contains(@href, ' + this.attributeValue(href) + ')]',
        e
      )
    }
  }
  return null
})

LocatorBuilders.add('xpath:position', function xpathPosition(e, opt_contextNode) {
  if (opt_contextNode == null) {
    const found = this.positionXPath(e)
    if (found !== undefined) return found
  }
  return this.positionXPathByEvaluate(e, opt_contextNode)
})

LocatorBuilders.add('xpath:innerText', function xpathInnerText(el) {
  const innerText = textProperty(el, 'innerText')
  if (innerText) {
    return `xpath=//${el.nodeName.toLowerCase()}[contains(.,'${innerText}')]`
  } else {
    return null
  }
})
