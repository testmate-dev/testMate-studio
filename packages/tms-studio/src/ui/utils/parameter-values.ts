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

// Values entered for a function call's parameters (TMD-14). Every value is
// stored as text; the type decides which input is shown and what it accepts.

const INT_PATTERN = /^-?\d+$/
const DECIMAL_PATTERN = /^-?(\d+(\.\d+)?|\.\d+)$/
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const DATETIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(:(\d{2})(\.\d{1,3})?)?$/

const characters = (text: string) => Array.from(text)

/** How a parameter's value is entered. */
export interface ParameterInput {
  kind: 'text' | 'boolean'
  inputType: string
  inputMode: '' | 'text' | 'numeric' | 'decimal'
  placeholder: string
}

/**
 * Which input a parameter type uses. Numbers use text inputs (with a numeric
 * keyboard hint) because number inputs accept letters in Firefox but not in
 * Chromium.
 *
 * @param type the parameter's type ('' or undefined for any)
 */
export function parameterInput(type: string | undefined): ParameterInput {
  switch (type) {
    case 'int':
      return { kind: 'text', inputType: 'text', inputMode: 'numeric', placeholder: 'whole number, e.g. 42' }
    case 'float':
    case 'double':
      return { kind: 'text', inputType: 'text', inputMode: 'decimal', placeholder: 'number, e.g. 3.14' }
    case 'char':
      return { kind: 'text', inputType: 'text', inputMode: 'text', placeholder: 'one character' }
    case 'boolean':
      return { kind: 'boolean', inputType: '', inputMode: '', placeholder: '' }
    case 'date':
      return { kind: 'text', inputType: 'date', inputMode: '', placeholder: '' }
    case 'datetime':
      return { kind: 'text', inputType: 'datetime-local', inputMode: '', placeholder: '' }
    case 'list':
      return { kind: 'text', inputType: 'text', inputMode: 'text', placeholder: 'a, b, c' }
    case 'json':
      return { kind: 'text', inputType: 'text', inputMode: 'text', placeholder: '{"key": "value"}' }
    default:
      return { kind: 'text', inputType: 'text', inputMode: 'text', placeholder: 'text' }
  }
}

/**
 * Whether text could still become a valid value while it is being typed,
 * e.g. `-` or `3.` for a float. Input that fails this is rejected as typed.
 *
 * @param type the parameter's type
 * @param text the input's text
 */
export function isPartialParameterValue(type: string | undefined, text: string): boolean {
  switch (type) {
    case 'int':
      return /^-?\d*$/.test(text)
    case 'float':
    case 'double':
      return /^-?\d*\.?\d*$/.test(text)
    case 'char':
      return characters(text).length <= 1
    default:
      return true
  }
}

const isRealDate = (year: string, month: string, day: string) => {
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
  )
}

/**
 * Splits one line of comma-separated values. Values are trimmed, and may be
 * quoted ("a, b") with "" for a quote inside quotes.
 *
 * @param text the CSV text
 * @returns the values, or null if a quote is not closed
 */
export function parseCsvList(text: string): string[] | null {
  const values: string[] = []
  let current = ''
  let quoted = false
  let wasQuoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        current += '"'
        i++
      } else if (char === '"') {
        quoted = false
      } else {
        current += char
      }
    } else if (char === '"' && current.trim() === '') {
      quoted = true
      wasQuoted = true
      current = ''
    } else if (char === ',') {
      values.push(wasQuoted ? current : current.trim())
      current = ''
      wasQuoted = false
    } else if (!(wasQuoted && /\s/.test(char))) {
      current += char
    }
  }
  if (quoted) return null
  values.push(wasQuoted ? current : current.trim())
  return values
}

/**
 * Checks a complete value against its type. An empty value has no error;
 * it just has not been entered yet.
 *
 * @param type the parameter's type
 * @param value the entered value
 * @returns an error message, or '' when the value fits
 */
export function parameterValueError(type: string | undefined, value: unknown): string {
  if (typeof value !== 'string' || value === '') return ''
  switch (type) {
    case 'int':
      return INT_PATTERN.test(value) ? '' : 'Enter a whole number.'
    case 'float':
    case 'double':
      return DECIMAL_PATTERN.test(value) ? '' : 'Enter a number, e.g. 3.14.'
    case 'char':
      return characters(value).length === 1 ? '' : 'Enter exactly one character.'
    case 'boolean':
      return value === 'true' || value === 'false' ? '' : 'Choose true or false.'
    case 'date': {
      const match = value.match(DATE_PATTERN)
      return match && isRealDate(match[1], match[2], match[3]) ? '' : 'Enter a date.'
    }
    case 'datetime': {
      const match = value.match(DATETIME_PATTERN)
      const valid =
        match &&
        isRealDate(match[1], match[2], match[3]) &&
        Number(match[4]) < 24 &&
        Number(match[5]) < 60 &&
        (match[7] === undefined || Number(match[7]) < 60)
      return valid ? '' : 'Enter a date and time.'
    }
    case 'list':
      return parseCsvList(value) ? '' : 'Close the quote in the list.'
    case 'json':
      try {
        JSON.parse(value)
        return ''
      } catch (e) {
        return 'Enter valid JSON.'
      }
    default:
      return ''
  }
}

/**
 * Where Tab or Enter goes from a parameter: the next one, and from the last
 * one, back to the first without a value. -1 means every parameter has a
 * value and entry is finished.
 *
 * @param values the entered values, in parameter order
 * @param index the parameter being left
 */
export function nextParameterIndex(values: unknown[], index: number): number {
  if (index < values.length - 1) return index + 1
  return values.findIndex(value => typeof value !== 'string' || value === '')
}
