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

import {
  isDynamicValue,
  isUtilityClass,
  isStableClass,
  scoreLocator,
  rankLocators,
  compactPath,
  renderCssPath,
  renderXPath,
} from '../../src/common/selector-stability'
import type { PathStep } from '../../src/common/selector-stability'

describe('isDynamicValue', () => {
  it.each([
    'ember1234',
    ':r5:',
    ':R2a6:',
    'mui-42',
    'headlessui-menu-button-3',
    'radix-:r1:',
    'react-select-2-input',
    'css-1x2y3z',
    'sc-bdVaJa',
    'Button_x9k3q2',
    'field-20261130',
    '3f2a9c1e-8b7d-4e0a-9c55-0d1e2f3a4b5c',
    'node-a1b2c3d4e5',
    'textfield-id-3',
    '12-tbl-tf-id',
    'row_5_name',
    'items[2].qty',
    'cell:4',
    'j_idt23',
    'mainForm:j_idt45:name',
    'ctl00_MainContent_rpt_ctl03_txtQty',
    'row12',
    'field3',
    'vs1__combobox',
    'ng-tns-c12-3',
    'mat-input-0',
    'cdk-overlay-2',
    'pr_id_12',
    '__BVID__23',
    'el-id-1024-5',
    'dijit_form_TextBox_0',
    'react-aria-:R2a6:',
    'uniqName_1_2',
  ])('flags %s as generated', value => {
    expect(isDynamicValue(value)).toBe(true)
  })

  it.each([
    'email',
    'first_name',
    'preferred_time-afternoon',
    'step10',
    'address2',
    'submit-button',
    'h1',
    'nav-main',
    'ctl00_MainContent_txtName',
    'mainForm:email',
    '2fa-code',
    'oauth2',
  ])(
    'keeps %s',
    value => {
      expect(isDynamicValue(value)).toBe(false)
    }
  )
})

describe('isUtilityClass', () => {
  it.each([
    'text-sm',
    'mt-1',
    'px-3.5',
    'bg-indigo-600',
    'text-gray-700',
    'rounded-md',
    'shadow-sm',
    'cursor-pointer',
    'sm:col-span-2',
    'hover:bg-indigo-500',
    'w-1/2',
    'w-[10px]',
    'grid-cols-2',
    'space-y-4',
    'block',
    'flex',
    'sr-only',
    'col-md-6',
    'd-flex',
    'mb-3',
  ])('flags %s', name => {
    expect(isUtilityClass(name)).toBe(true)
  })

  it.each(['order-summary', 'text-input', 'content-area', 'btn-primary', 'form-control', 'nav', 'top-bar', 'card'])(
    'keeps %s',
    name => {
      expect(isUtilityClass(name)).toBe(false)
    }
  )

  it('rejects generated classes as selector hooks', () => {
    expect(isStableClass('card')).toBe(true)
    expect(isStableClass('css-1x2y3z')).toBe(false)
    expect(isStableClass('text-sm')).toBe(false)
  })
})

describe('scoreLocator', () => {
  it('orders id, then css selectors, then name, then xpath', () => {
    const scores = [
      scoreLocator('id=save', 'id'),
      scoreLocator('css=*[data-testid="save"]', 'css:data-attr'),
      scoreLocator('css=#form button.save', 'css:path'),
      scoreLocator('css=#form > button', 'css:finder'),
      scoreLocator('name=save', 'name'),
      scoreLocator("xpath=//button[@name='save']", 'xpath:attributes'),
      scoreLocator("xpath=//form[@id='form']//button", 'xpath:path'),
    ]
    expect([...scores].sort((a, b) => b - a)).toEqual(scores)
  })

  it('puts numbered and generated ids below everything else', () => {
    const numbered = scoreLocator('id=textfield-id-3', 'id')
    expect(numbered).toBeLessThan(scoreLocator('xpath=/html/body/table/tr[3]/td[2]/input', 'xpath:position'))
    expect(scoreLocator('name=qty-3', 'name')).toBeLessThan(scoreLocator('xpath=//td[2]/input', 'xpath:position'))
  })

  it('takes a page check for numbered values', () => {
    const series = (value: string) => value === 'qty3'
    expect(scoreLocator('id=qty3', 'id', { isDynamic: series })).toBeLessThan(scoreLocator('css=tr', 'css:path'))
    expect(scoreLocator('id=qty3', 'id')).toBeGreaterThan(scoreLocator('css=tr', 'css:path'))
  })

  it('puts selectors made only of tags below name and link text', () => {
    expect(scoreLocator('css=a', 'css:path')).toBeLessThan(scoreLocator('linkText=Help', 'linkText'))
    expect(scoreLocator('css=div > span:nth-of-type(2)', 'css:path')).toBeLessThan(scoreLocator('name=q', 'name'))
    expect(scoreLocator('xpath=//div/span[2]', 'xpath:path')).toBeLessThan(scoreLocator("xpath=//span[@title='x']", 'xpath:attributes'))
    expect(scoreLocator('css=div.card > span', 'css:path')).toBeGreaterThan(scoreLocator('name=q', 'name'))
  })

  it('ignores # and . inside quoted values', () => {
    expect(scoreLocator('css=input[placeholder="Order #12345"]', 'css:placeholder')).toBe(
      scoreLocator('css=input[placeholder="Name"]', 'css:placeholder')
    )
  })

  it('drops generated ids below a css path', () => {
    expect(scoreLocator('id=ember1234', 'id')).toBeLessThan(scoreLocator('css=#form > button', 'css:finder'))
    expect(scoreLocator("xpath=//input[@id=':r5:']", 'xpath:attributes')).toBeLessThan(
      scoreLocator("xpath=//input[@name='email']", 'xpath:attributes')
    )
  })

  it('penalises positions and utility classes', () => {
    expect(scoreLocator('css=.text-sm:nth-child(2)', 'css:finder')).toBeLessThan(scoreLocator('css=.answer', 'css:finder'))
    expect(scoreLocator('xpath=//div[2]/label[1]', 'xpath:idRelative')).toBeLessThan(
      scoreLocator('xpath=//div/label', 'xpath:idRelative')
    )
  })

  it('penalises locators that find more than one element', () => {
    expect(scoreLocator('name=preferred_time', 'name', { matches: 3 })).toBeLessThan(
      scoreLocator('css=input[name="preferred_time"][value="morning"]', 'css:name-value', { matches: 1 })
    )
  })
})

describe('rankLocators', () => {
  it('puts the most stable locator first and keeps every locator', () => {
    const recorded: Array<[string, string]> = [
      ['id=ember1234', 'id'],
      ['css=.text-sm:nth-child(2)', 'css:finder'],
      ["xpath=//input[@name='email']", 'xpath:attributes'],
      ['css=*[data-testid="email"]', 'css:data-attr'],
      ['xpath=/html/body/form/input[2]', 'xpath:position'],
    ]
    const ranked = rankLocators(recorded)
    expect(ranked[0]).toEqual(['css=*[data-testid="email"]', 'css:data-attr'])
    expect(ranked[ranked.length - 2]).toEqual(['xpath=/html/body/form/input[2]', 'xpath:position'])
    expect(ranked[ranked.length - 1]).toEqual(['id=ember1234', 'id'])
    expect(ranked).toHaveLength(recorded.length)
    expect(new Set(ranked)).toEqual(new Set(recorded))
  })

  it('keeps the recorded order for equal scores', () => {
    const recorded: Array<[string, string]> = [
      ['id=email', 'id'],
      ['id=email-again', 'id'],
    ]
    expect(rankLocators(recorded)).toEqual(recorded)
  })

  it('uses match counts to demote ambiguous locators', () => {
    const recorded: Array<[string, string]> = [
      ['name=preferred_time', 'name'],
      ['css=input[name="preferred_time"][value="morning"]', 'css:name-value'],
    ]
    const counts: Record<string, number> = { 'name=preferred_time': 3 }
    expect(rankLocators(recorded, { countMatches: locator => counts[locator] || 1 })[0][1]).toBe('css:name-value')
  })
})

describe('compactPath', () => {
  const named = (css: string, tag: string, predicates: string, position: number | null = null): PathStep => ({
    named: true,
    position,
    css,
    xpath: { tag, predicates },
  })
  const bare = (tag: string, position: number | null = null): PathStep => ({
    named: false,
    position,
    css: tag,
    xpath: { tag, predicates: '' },
  })
  const modal = [
    named('#mainModal', 'div', "[@id='mainModal']"),
    bare('div'),
    named('section.contentWrapper', 'section', "[contains(@class,'contentWrapper')]"),
    bare('div'),
    bare('div'),
    named('div.buttonArea', 'div', "[contains(@class,'buttonArea')]"),
    named('button.acceptButton', 'button', "[contains(@class,'acceptButton')]"),
  ]

  it('leaves out steps with nothing to identify them', () => {
    expect(compactPath(modal, renderCssPath, () => true)).toBe(
      '#mainModal section.contentWrapper div.buttonArea > button.acceptButton'
    )
    expect(compactPath(modal, renderXPath, () => true)).toBe(
      "//div[@id='mainModal']//section[contains(@class,'contentWrapper')]//div[contains(@class,'buttonArea')]/button[contains(@class,'acceptButton')]"
    )
  })

  it('puts steps back with their position until only the target is found', () => {
    // #orders > tbody > tr(3rd) > td(2nd) > input
    const cell = [named('#orders', 'table', "[@id='orders']"), bare('tbody'), bare('tr', 3), bare('td', 2), bare('input')]
    const tried: string[] = []
    const unique = (selector: string) => {
      tried.push(selector)
      return selector.includes('tr:nth-of-type(3)')
    }
    expect(compactPath(cell, renderCssPath, unique)).toBe('#orders tr:nth-of-type(3) > td:nth-of-type(2) > input')
    expect(tried).toEqual([
      '#orders input',
      '#orders td:nth-of-type(2) > input',
      '#orders tr:nth-of-type(3) > td:nth-of-type(2) > input',
    ])
    expect(compactPath(cell, renderXPath, xpath => xpath.includes('tr[3]'))).toBe(
      "//table[@id='orders']//tr[3]/td[2]/input"
    )
  })

  it('gives up when nothing is unique', () => {
    expect(compactPath([bare('div'), bare('span')], renderCssPath, () => false)).toBeNull()
  })
})
