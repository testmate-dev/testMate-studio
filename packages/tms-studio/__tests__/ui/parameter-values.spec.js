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
  isPartialParameterValue,
  nextParameterIndex,
  parameterInput,
  parameterValueError,
  parseCsvList,
} from '../../src/ui/utils/parameter-values'

describe('parameter values', () => {
  describe('parameterInput', () => {
    it('uses pickers for dates and a choice for booleans', () => {
      expect(parameterInput('date').inputType).toBe('date')
      expect(parameterInput('datetime').inputType).toBe('datetime-local')
      expect(parameterInput('boolean').kind).toBe('boolean')
    })
    it('uses text inputs with a numeric keyboard for numbers', () => {
      expect(parameterInput('int')).toMatchObject({ inputType: 'text', inputMode: 'numeric' })
      expect(parameterInput('double')).toMatchObject({ inputType: 'text', inputMode: 'decimal' })
      expect(parameterInput(undefined).inputType).toBe('text')
    })
  })

  describe('isPartialParameterValue', () => {
    it('only lets digits be typed into an int', () => {
      expect(isPartialParameterValue('int', '-')).toBe(true)
      expect(isPartialParameterValue('int', '42')).toBe(true)
      expect(isPartialParameterValue('int', '4a')).toBe(false)
      expect(isPartialParameterValue('int', '4.2')).toBe(false)
    })
    it('lets one decimal point be typed into a float', () => {
      expect(isPartialParameterValue('float', '3.')).toBe(true)
      expect(isPartialParameterValue('double', '-.5')).toBe(true)
      expect(isPartialParameterValue('float', '3.1.4')).toBe(false)
      expect(isPartialParameterValue('float', 'x')).toBe(false)
    })
    it('limits a char to one character, counting emoji as one', () => {
      expect(isPartialParameterValue('char', 'a')).toBe(true)
      expect(isPartialParameterValue('char', '😀')).toBe(true)
      expect(isPartialParameterValue('char', 'ab')).toBe(false)
    })
    it('accepts anything for other types', () => {
      expect(isPartialParameterValue('json', '{')).toBe(true)
      expect(isPartialParameterValue('string', 'any text')).toBe(true)
    })
  })

  describe('parameterValueError', () => {
    it('treats an empty value as not entered yet', () => {
      expect(parameterValueError('int', '')).toBe('')
    })
    it('checks numbers', () => {
      expect(parameterValueError('int', '-7')).toBe('')
      expect(parameterValueError('int', '-')).not.toBe('')
      expect(parameterValueError('float', '3.14')).toBe('')
      expect(parameterValueError('float', '.5')).toBe('')
      expect(parameterValueError('float', '3.')).not.toBe('')
    })
    it('checks chars and booleans', () => {
      expect(parameterValueError('char', 'x')).toBe('')
      expect(parameterValueError('char', 'xy')).not.toBe('')
      expect(parameterValueError('boolean', 'false')).toBe('')
      expect(parameterValueError('boolean', 'yes')).not.toBe('')
    })
    it('checks real dates and times', () => {
      expect(parameterValueError('date', '2026-02-28')).toBe('')
      expect(parameterValueError('date', '2026-02-30')).not.toBe('')
      expect(parameterValueError('date', '28/02/2026')).not.toBe('')
      expect(parameterValueError('datetime', '2026-02-28T09:30')).toBe('')
      expect(parameterValueError('datetime', '2026-02-28T09:30:15')).toBe('')
      expect(parameterValueError('datetime', '2026-02-28T24:00')).not.toBe('')
    })
    it('checks lists and JSON', () => {
      expect(parameterValueError('list', 'a, "b, c"')).toBe('')
      expect(parameterValueError('list', 'a, "b')).not.toBe('')
      expect(parameterValueError('json', '{"a": [1, 2]}')).toBe('')
      expect(parameterValueError('json', '{a: 1}')).not.toBe('')
    })
    it('accepts any text for untyped and string parameters', () => {
      expect(parameterValueError('', 'whatever')).toBe('')
      expect(parameterValueError('string', '$5')).toBe('')
    })
  })

  describe('parseCsvList', () => {
    it('splits and trims values', () => {
      expect(parseCsvList('red, green ,blue')).toEqual(['red', 'green', 'blue'])
    })
    it('keeps commas and quotes inside quoted values', () => {
      expect(parseCsvList('"a, b", "say ""hi"""')).toEqual(['a, b', 'say "hi"'])
    })
    it('returns null for an unclosed quote', () => {
      expect(parseCsvList('"open')).toBe(null)
    })
  })

  describe('nextParameterIndex', () => {
    it('moves to the next parameter', () => {
      expect(nextParameterIndex(['a', '', ''], 0)).toBe(1)
    })
    it('goes back to the first empty one from the last', () => {
      expect(nextParameterIndex(['a', '', 'c'], 2)).toBe(1)
    })
    it('finishes once every parameter has a value', () => {
      expect(nextParameterIndex(['a', 'b'], 1)).toBe(-1)
      expect(nextParameterIndex([], 0)).toBe(-1)
    })
  })
})
