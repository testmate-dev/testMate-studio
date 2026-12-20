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

import { FormCommitWatcher, getButton, resolveField } from '../../src/content/form-context'
import type { FormCommit } from '../../src/content/form-context'

// Minimal stand-ins for DOM elements: the Jest environment has no DOM
interface FakeElement {
  tagName: string
  parent: FakeElement | null
  control?: Element
  form?: Element
  getAttribute(name: string): string | null
  matches(selector: string): boolean
  closest(selector: string): FakeElement | null
}
interface ElementOptions {
  attributes?: Record<string, string>
  parent?: Element | null
  control?: Element
  form?: Element
}
// The code under test only reads what FakeElement provides
const element = (tagName: string, { attributes = {}, parent = null, control, form }: ElementOptions = {}) => {
  const el: FakeElement = {
    tagName: tagName.toUpperCase(),
    parent: parent as FakeElement | null,
    control,
    form,
    getAttribute: name => (name in attributes ? attributes[name] : null),
    matches: selector => selector.split(',').some(part => matchesOne(el, part.trim())),
    closest: selector => {
      for (let current: FakeElement | null = el; current; current = current.parent) {
        if (current.matches(selector)) return current
      }
      return null
    },
  }
  return el as unknown as Element
}
const matchesOne = (el: FakeElement, selector: string) => {
  const match = selector.match(/^([a-z]*)(?:\[([a-z-]+)="([^"]*)"\])?$/)
  if (!match) return false
  const [, tag, attribute, value] = match
  if (tag && el.tagName.toLowerCase() !== tag) return false
  return !attribute || el.getAttribute(attribute) === value
}

describe('field context', () => {
  it('resolves a click on a label, or on text inside one, to its field', () => {
    const radio = element('input', { attributes: { type: 'radio' } })
    const label = element('label', { control: radio })
    const text = element('span', { parent: label })
    expect(resolveField(label)).toBe(radio)
    expect(resolveField(text)).toBe(radio)
    expect(resolveField(radio)).toBe(radio)
  })

  it('leaves a label without a field alone', () => {
    const label = element('label')
    expect(resolveField(label)).toBe(label)
  })

  it('finds the button an element is, or is inside', () => {
    const button = element('button')
    const icon = element('span', { parent: button })
    const submit = element('input', { attributes: { type: 'submit' } })
    const link = element('a')
    expect(getButton(icon)).toBe(button)
    expect(getButton(submit)).toBe(submit)
    expect(getButton(link)).toBe(null)
  })
})

describe('form commit watcher', () => {
  const watcherWithField = (groupKey?: string) => {
    const reports: FormCommit[] = []
    // The watcher only listens on the window, which these tests never use
    const watcher = new FormCommitWatcher({} as Window, report => reports.push(report), () => '')
    if (groupKey) watcher.track({} as Element, { isFillable: true, groupKey })
    return { watcher, reports }
  }

  it('reports a click on a button that does not submit a form', () => {
    const { watcher, reports } = watcherWithField('css=.card')
    watcher.buttonClicked({ isButton: true, submitsForm: false, groupKey: 'css=.card' })
    expect(reports).toEqual([{ trigger: 'click', groupKey: 'css=.card' }])
  })

  it('leaves submit buttons to the submit event', () => {
    const { watcher, reports } = watcherWithField('id=login')
    watcher.buttonClicked({ isButton: true, submitsForm: true, groupKey: 'id=login' })
    expect(reports).toEqual([])
  })

  it('ignores buttons in groups with no filled fields, and non-buttons', () => {
    const { watcher, reports } = watcherWithField('id=login')
    watcher.buttonClicked({ isButton: true, submitsForm: false, groupKey: 'id=other' })
    watcher.buttonClicked({ isButton: false, groupKey: 'id=login' })
    expect(reports).toEqual([])
  })
})
