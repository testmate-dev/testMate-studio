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

export default function LocatorBuilders(window) {
  this.window = window
}

LocatorBuilders.prototype.detach = function() {}

LocatorBuilders.prototype.buildWith = function(name, e, opt_contextNode) {
  return LocatorBuilders.builderMap[name].call(this, e, opt_contextNode)
}

LocatorBuilders.prototype.elementEquals = function(name, e, locator) {
  let fe = this.findElement(locator)
  //TODO: add match function to the ui locator builder, note the inverted parameters
  return (
    e == fe ||
    (LocatorBuilders.builderMap[name] &&
      LocatorBuilders.builderMap[name].match &&
      LocatorBuilders.builderMap[name].match(e, fe))
  )
}

LocatorBuilders.prototype.build = function(e) {
  let locators = this.buildAll(e)
  if (locators.length > 0) {
    return locators[0][0]
  } else {
    return 'LOCATOR_DETECTION_FAILED'
  }
}

LocatorBuilders.prototype.buildAll = function(el) {
  // Page-wide lookups are shared by the builders of this call only, since the
  // page can change between calls
  const ownsCache = !this.cache
  if (ownsCache) this.cache = newPageCache()
  try {
    return this.buildAllUncached(el)
  } finally {
    if (ownsCache) this.cache = null
  }
}

/**
 * Remembers page-wide lookups during one buildAll call. Without it each
 * builder rescanned the page for every id, class and ancestor, which blocked
 * the browser for over a second per click on large pages (Penpot).
 */
function newPageCache() {
  return {
    idCounts: null, // id -> how many elements have it
    shapeCounts: null, // id or name with its numbers blanked -> how many elements have one like it
    generated: new Map(), // value -> isGeneratedValue
    classCounts: new Map(), // class -> how many elements have it
    pathSteps: new Map(), // element -> pathSteps
    singleMatch: new Map(), // type + selector -> the only element found, or null
  }
}

// Blanks the numbers so row3 and row12 look the same
const numberShape = text => text.replace(/\d+/g, '\0')

/**
 * Counts every id, and every id or name shape, in one pass over the page.
 */
LocatorBuilders.prototype.pageCounts = function() {
  const cache = this.cache || newPageCache()
  if (!cache.idCounts) {
    const idCounts = new Map()
    const shapeCounts = new Map()
    const add = (map, key) => map.set(key, (map.get(key) || 0) + 1)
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
  return cache
}

LocatorBuilders.prototype.buildAllUncached = function(el) {
  let locator
  let locators = []
  for (let i = 0; i < LocatorBuilders.order.length; i++) {
    let finderName = LocatorBuilders.order[i]
    try {
      locator = this.buildWith(finderName, el)
      if (locator) {
        locator = String(locator)
        //Samit: The following is a quickfix for above commented code to stop exceptions on almost every locator builder
        //TODO: the builderName should NOT be used as a strategy name, create a feature to allow locatorBuilders to specify this kind of behaviour
        //TODO: Useful if a builder wants to capture a different element like a parent. Use the this.elementEquals
        let fe = this.findElement(locator)
        if (el == fe) {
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
 * @returns {boolean}
 */
LocatorBuilders.prototype.isGeneratedValue = function(value) {
  const text = String(value || '')
  const generated = this.cache && this.cache.generated
  if (generated && generated.has(text)) return generated.get(text)
  const result =
    isDynamicValue(text) || (/\d/.test(text) && (this.pageCounts().shapeCounts.get(numberShape(text)) || 0) >= 3)
  if (generated) generated.set(text, result)
  return result
}

// Hooks that name an element well enough to start a path from, when unique
const ANCHOR_ATTRIBUTES = [...TEST_ATTRIBUTES, 'name', 'aria-label']
// Weaker hooks, used after classes; the last group only for the target
const WEAK_ATTRIBUTES = ['role']
const TARGET_ATTRIBUTES = ['for', 'placeholder', 'title', 'alt', 'type']
// Elements whose visible text names them, for XPath
const TEXT_TAGS = /^(A|BUTTON|LABEL|OPTION|SUMMARY|LEGEND|TH|TD|LI|SPAN|H[1-6])$/
const MAX_TEXT_LENGTH = 50

const normalizedText = element => String(element.textContent || '').replace(/\s+/g, ' ').trim()

/**
 * Returns the element's id when it is fixed and unique, so it can anchor a
 * path.
 */
LocatorBuilders.prototype.anchorId = function(element) {
  const id = element.getAttribute && element.getAttribute('id')
  if (!id || this.isGeneratedValue(id)) return null
  return this.pageCounts().idCounts.get(id) === 1 ? id : null
}

/**
 * Counts the elements with a class, once per buildAll call.
 */
LocatorBuilders.prototype.classCount = function(name) {
  const counts = this.cache && this.cache.classCounts
  if (counts && counts.has(name)) return counts.get(name)
  const count = this.window.document.getElementsByClassName(name).length
  if (counts) counts.set(name, count)
  return count
}

/**
 * Returns the element's position among siblings with the same tag, or null
 * when it is the only one.
 */
LocatorBuilders.prototype.tagPosition = function(element) {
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
LocatorBuilders.prototype.pathStep = function(element, isTarget) {
  const tag = element.nodeName.toLowerCase()
  const position = this.tagPosition(element)
  const step = (css, predicates, anchor = false) => ({ named: true, anchor, position, css, xpath: { tag, predicates } })
  const attributeStep = (attr, anchor) => {
    const value = element.getAttribute(attr)
    if (!value || this.isGeneratedValue(value)) return null
    // type only tells inputs apart: input[type="email"], not button[type="button"]
    if (attr === 'type' && (element.nodeName !== 'INPUT' || /^text$/i.test(value))) return null
    return step(`${tag}[${attr}="${cssString(value)}"]`, `[@${attr}=${this.attributeValue(value)}]`, anchor)
  }
  const firstOf = (attrs, anchor) => {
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
    .map(name => ({ name, count: this.classCount(name) }))
    .sort((a, b) => a.count - b.count)
  if (classes.length) {
    const name = classes[0].name
    return step(
      `${tag}.${cssIdent(this.window, name)}`,
      // short form; findsOnly checks it can't also match a longer class name here
      `[contains(@class,${this.attributeValue(name)})]`
    )
  }
  const weak = firstOf(isTarget ? [...WEAK_ATTRIBUTES, ...TARGET_ATTRIBUTES] : WEAK_ATTRIBUTES, false)
  if (weak) return weak
  const bare = { named: false, anchor: false, position, css: tag, xpath: { tag, predicates: '' } }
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
LocatorBuilders.prototype.pathSteps = function(e) {
  const cached = this.cache && this.cache.pathSteps.get(e)
  if (cached) return cached.slice()
  const document = this.window.document
  const isAnchor = step => step.anchor && this.singleMatch('css', step.css) === step.element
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
 * Returns the only element a CSS selector or XPath finds, or null when it
 * finds none or several. Remembered for the rest of the buildAll call.
 */
LocatorBuilders.prototype.singleMatch = function(type, selector) {
  const key = type + '\0' + selector
  const cache = this.cache && this.cache.singleMatch
  if (cache && cache.has(key)) return cache.get(key)
  let match = null
  try {
    const document = this.window.document
    if (type === 'css') {
      const found = document.querySelectorAll(selector)
      if (found.length === 1) match = found[0]
    } else {
      const found = document.evaluate(selector, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null)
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
LocatorBuilders.prototype.findsOnly = function(e, type, selector) {
  return this.singleMatch(type, selector) === e
}

function cssIdent(window, value) {
  return window.CSS && window.CSS.escape ? window.CSS.escape(value) : String(value).replace(/([^A-Za-z0-9_-])/g, '\\$1')
}

/**
 * Counts how many elements a locator finds, or returns undefined when that
 * can't be told cheaply (xpath and link text).
 *
 * @param loc the locator, with its strategy prefix
 * @returns {number|undefined}
 */
LocatorBuilders.prototype.countMatches = function(loc) {
  try {
    const locator = parse_locator(loc, true)
    const document = this.window.document
    if (locator.type === 'css') return document.querySelectorAll(locator.string).length
    if (locator.type === 'name') return document.getElementsByName(locator.string).length
    if (locator.type === 'id') return document.querySelectorAll(`[id="${cssString(locator.string)}"]`).length
  } catch (error) {
    // an invalid selector is left unscored
  }
  return undefined
}

/**
 * Escapes a value for use inside a double-quoted CSS attribute selector.
 */
function cssString(value) {
  return String(value).replace(/["\\]/g, '\\$&').replace(/\n/g, '\\a ')
}

LocatorBuilders.prototype.findElement = function(loc) {
  try {
    const locator = parse_locator(loc, true)
    // The bundled library walks every element of the page before each XPath
    // lookup, which made recording on large pages (Penpot, Figma-like apps)
    // block the browser. The browser's own evaluate is enough for unprefixed
    // XPaths; prefixed ones (x: for XHTML) still go through the library.
    if (locator.type === 'xpath' && !/(^|[/[(@])[A-Za-z_][\w.-]*:[A-Za-z_*]/.test(locator.string)) {
      const document = this.window.document
      return document.evaluate(locator.string, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null)
        .singleNodeValue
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

LocatorBuilders.order = []
LocatorBuilders.builderMap = {}
LocatorBuilders._preferredOrder = []
// NOTE: for some reasons we does not use this part
// classObservable(LocatorBuilders);

LocatorBuilders.add = function(name, finder) {
  this.order.push(name)
  this.builderMap[name] = finder
  this._orderChanged()
}

/**
 * Call when the order or preferred order changes
 */
LocatorBuilders._orderChanged = function() {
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
LocatorBuilders.setPreferredOrder = function(preferredOrder) {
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
LocatorBuilders.getPreferredOrder = function() {
  return this._preferredOrder
}

/**
 * Sorts arrayToSort in the order of elements in sortOrderReference
 * @param arrayToSort
 * @param sortOrderReference
 */
LocatorBuilders._sortByRefOrder = function(arrayToSort, sortOrderReference) {
  let raLen = sortOrderReference.length
  arrayToSort.sort(function(a, b) {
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
LocatorBuilders._ensureAllPresent = function(sourceArray, destArray) {
  let changed = false
  sourceArray.forEach(function(e) {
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
LocatorBuilders.prototype.attributeValue = function(value) {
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

LocatorBuilders.prototype.xpathHtmlElement = function(name) {
  if (this.window.document.contentType == 'application/xhtml+xml') {
    // "x:" prefix is required when testing XHTML pages
    return 'x:' + name
  } else {
    return name
  }
}

LocatorBuilders.prototype.relativeXPathFromParent = function(current) {
  let index = this.getNodeNbr(current)
  let currentPath = '/' + this.xpathHtmlElement(current.nodeName.toLowerCase())
  if (index > 0) {
    currentPath += '[' + (index + 1) + ']'
  }
  return currentPath
}

LocatorBuilders.prototype.getNodeNbr = function(current) {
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

LocatorBuilders.prototype.preciseXPath = function(xpath, e) {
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
    let text = e.textContent
    if (!text.match(/^\s*$/)) {
      return (
        'linkText=' + text.replace(/\xA0/g, ' ').replace(/^\s*(.*?)\s*$/, '$1')
      )
    }
  }
  return null
})

LocatorBuilders.add('name', function name(e) {
  if (e.name) {
    return 'name=' + e.name
  }
  return null
})

// A radio button or checkbox by its group and value, e.g. one answer of
// several sharing a name
LocatorBuilders.add('css:name-value', function cssNameValue(e) {
  if (e.nodeName != 'INPUT' || !/^(radio|checkbox)$/i.test(e.type)) return null
  const name = e.getAttribute('name')
  const value = e.getAttribute('value')
  if (!name || value == null || this.isGeneratedValue(name) || this.isGeneratedValue(value)) return null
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
  const selector = compactPath(this.pathSteps(e), renderCssPath, css => this.findsOnly(e, 'css', css))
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
    let text = e.textContent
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
    if (e.alt != '') {
      return this.preciseXPath(
        '//' +
          this.xpathHtmlElement('img') +
          '[@alt=' +
          this.attributeValue(e.alt) +
          ']',
        e
      )
    } else if (e.title != '') {
      return this.preciseXPath(
        '//' +
          this.xpathHtmlElement('img') +
          '[@title=' +
          this.attributeValue(e.title) +
          ']',
        e
      )
    } else if (e.src != '') {
      return this.preciseXPath(
        '//' +
          this.xpathHtmlElement('img') +
          '[contains(@src,' +
          this.attributeValue(e.src) +
          ')]',
        e
      )
    }
  }
  return null
})

LocatorBuilders.add('xpath:attributes', function xpathAttr(e) {
  const PREFERRED_ATTRIBUTES = [
    'id',
    'name',
    'value',
    'type',
    'action',
    'onclick',
  ]
  let i = 0

  function attributesXPath(name, attNames, attributes) {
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
    let attsMap = {}
    for (i = 0; i < atts.length; i++) {
      let att = atts[i]
      attsMap[att.name] = att.value
    }
    let names = []
    // try preferred attributes
    for (i = 0; i < PREFERRED_ATTRIBUTES.length; i++) {
      let name = PREFERRED_ATTRIBUTES[i]
      if (attsMap[name] != null) {
        names.push(name)
        let locator = attributesXPath.call(
          this,
          e.nodeName.toLowerCase(),
          names,
          attsMap
        )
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
  const xpath = compactPath(this.pathSteps(e), renderXPath, path => this.findsOnly(e, 'xpath', path))
  return xpath ? 'xpath=' + xpath : null
})

// A table cell's element found through its row's text, e.g.
// //table[@id='orders']//tr[td[normalize-space()='Item 2']]/td[2]/input, so it
// keeps working when rows are added, removed or sorted
LocatorBuilders.add('xpath:row', function xpathRow(e) {
  const cell = e.closest && e.closest('td, th')
  const row = cell && cell.parentElement
  if (!row || row.nodeName !== 'TR') return null
  const table = row.closest('table')
  if (!table) return null
  const rows = Array.from(table.rows)
  const tablePath =
    compactPath(this.pathSteps(table), renderXPath, xpath => this.findsOnly(table, 'xpath', xpath)) || '//table'
  let inner = ''
  for (let current = e; current !== cell; current = current.parentElement) {
    const position = this.tagPosition(current)
    inner = `/${current.nodeName.toLowerCase()}${position ? `[${position}]` : ''}` + inner
  }
  const cellPosition = this.tagPosition(cell)
  const cellStep = `${cell.nodeName.toLowerCase()}${cellPosition ? `[${cellPosition}]` : ''}`
  for (const keyCell of Array.from(row.cells)) {
    if (keyCell === cell) continue
    const text = normalizedText(keyCell)
    if (!text || text.length > MAX_TEXT_LENGTH) continue
    const elsewhere = rows.some(other => other !== row && Array.from(other.cells).some(c => normalizedText(c) === text))
    if (elsewhere) continue
    const key = `${keyCell.nodeName.toLowerCase()}[normalize-space()=${this.attributeValue(text)}]`
    const xpath = `${tablePath}//tr[${key}]/${cellStep}${inner}`
    if (this.findsOnly(e, 'xpath', xpath)) return 'xpath=' + xpath
  }
  return null
})

LocatorBuilders.add('xpath:idRelative', function xpathIdRelative(e) {
  let path = ''
  let current = e
  while (current != null) {
    if (current.parentNode != null) {
      path = this.relativeXPathFromParent(current) + path
      if (
        1 == current.parentNode.nodeType && // ELEMENT_NODE
        current.parentNode.getAttribute('id')
      ) {
        return this.preciseXPath(
          '//' +
            this.xpathHtmlElement(current.parentNode.nodeName.toLowerCase()) +
            '[@id=' +
            this.attributeValue(current.parentNode.getAttribute('id')) +
            ']' +
            path,
          e
        )
      }
    } else {
      return null
    }
    current = current.parentNode
  }
  return null
})

LocatorBuilders.add('xpath:href', function xpathHref(e) {
  if (e.attributes && e.hasAttribute('href')) {
    let href = e.getAttribute('href')
    if (href.search(/^http?:\/\//) >= 0) {
      return this.preciseXPath(
        '//' +
          this.xpathHtmlElement('a') +
          '[@href=' +
          this.attributeValue(href) +
          ']',
        e
      )
    } else {
      // use contains(), because in IE getAttribute("href") will return absolute path
      return this.preciseXPath(
        '//' +
          this.xpathHtmlElement('a') +
          '[contains(@href, ' +
          this.attributeValue(href) +
          ')]',
        e
      )
    }
  }
  return null
})

LocatorBuilders.add('xpath:position', function xpathPosition(
  e,
  opt_contextNode
) {
  let path = ''
  let current = e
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
})

LocatorBuilders.add('xpath:innerText', function xpathInnerText(el) {
  if (el.innerText) {
    return `xpath=//${el.nodeName.toLowerCase()}[contains(.,'${el.innerText}')]`
  } else {
    return null
  }
})
