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
  createId,
  escapeParameterReferences,
  isFunctionItem,
  mapItemValues,
  parseParameterReferences,
  replaceParameterReferences,
} from '../../common/function-model'
import type {
  CallArguments,
  FieldContext,
  FunctionCall,
  FunctionDefinition,
  FunctionParameter,
  RecordingItem,
  Target,
} from '../../common/types'

export {
  bindArguments,
  escapeParameterReferences,
  isFunctionItem,
  replaceParameterReferences,
} from '../../common/function-model'

// No `$`: parameters are referenced PHP-style as `$name` / `{$name}` in line
// values, so a `$` inside a name would be ambiguous
const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/
// Parameters may also use `-`, but not at the end, where `$name-` would be
// ambiguous
const PARAMETER_NAME_PATTERN = /^[A-Za-z_](?:[A-Za-z0-9_-]*[A-Za-z0-9_])?$/

// Selectable parameter types; an untyped parameter is shown as "any"
export const PARAMETER_TYPES = [
  'string',
  'char',
  'int',
  'float',
  'double',
  'boolean',
  'date',
  'datetime',
  'list',
  'json',
] as const

export type ParameterType = (typeof PARAMETER_TYPES)[number]

/** A parameter carrying a value, e.g. the value a removed parameter had. */
export interface ParameterWithValue extends FunctionParameter {
  value?: string
}

/** Ties a parameter to the recorded value it replaces. */
export interface ParameterLink {
  stepIndex: number
  prefix?: string
  value: string
  /** set when the value is a nested call's argument */
  argument?: string
}

/** A parameter suggested for a new function. */
export interface ParameterSuggestion {
  stepIndex: number
  name: string
  type: ParameterType
  value: string
  prefix: string
  argument?: string
}

/** A parameter as edited in the function modal. */
export interface DraftParameter extends ParameterWithValue {
  link?: ParameterLink
  /** the parameter's name before editing, when it existed before */
  originalName?: string
}

/** A function as edited in the function modal. */
export interface FunctionDraft {
  name: string
  description?: string
  parameters: Array<Omit<DraftParameter, 'type' | 'link'> & { type: string; link?: ParameterLink | null }>
}

/** The recording's items, function library and copied items. */
export interface FunctionState {
  items: RecordingItem[]
  functions: FunctionDefinition[]
  copied: RecordingItem[]
}

/**
 * @param name a function or parameter name
 * @returns whether the name is a valid identifier
 */
export function isValidIdentifier(name: string): boolean {
  return IDENTIFIER_PATTERN.test(name)
}

/**
 * @param name a parameter name
 * @returns whether the name is valid: ASCII letters, digits, `_` and `-`,
 * starting with a letter or `_` and not ending with `-`
 */
export function isValidParameterName(name: string): boolean {
  return PARAMETER_NAME_PATTERN.test(name)
}

/** Creates a unique ID for a function definition. */
export function createFunctionId(): string {
  return createId('fn')
}

/** Creates a unique ID for a function call. */
export function createCallId(): string {
  return createId('call')
}

const MAX_SIGNATURE_VALUE_LENGTH = 20

const formatSignatureValue = (value: string) =>
  value.length > MAX_SIGNATURE_VALUE_LENGTH
    ? `${value.slice(0, MAX_SIGNATURE_VALUE_LENGTH)}…`
    : value

/** Enough of a function to show its signature. */
export interface SignatureSource {
  name: string
  parameters?: ParameterWithValue[]
}

/**
 * Formats a function's signature, omitting types for untyped parameters and
 * showing values where set, e.g. `login(username: string = bob, remember)`.
 *
 * @param fn the function definition
 * @param args the call's arguments (by parameter name); defaults to values
 * stored on the parameters
 */
export function formatSignature(fn: SignatureSource, args?: CallArguments): string {
  return `${fn.name}(${signatureParameters(fn, args).join(', ')})`
}

/**
 * The parameters of a signature as formatted by formatSignature, one string
 * per parameter, e.g. `['username: string = bob', 'remember']`.
 *
 * @param fn the function definition
 * @param args the call's arguments; defaults to values stored on the
 * parameters
 */
export function signatureParameters(fn: SignatureSource, args?: CallArguments): string[] {
  return (fn.parameters || []).map(p => {
    const declaration = p.type ? `${p.name}: ${p.type}` : p.name
    const value = args ? args[p.name] : p.value
    return typeof value === 'string' && value
      ? `${declaration} = ${formatSignatureValue(value)}`
      : declaration
  })
}

// Commands whose value the user typed or selected, and so may vary per use
const PARAMETERIZABLE_COMMANDS = ['type', 'editContent', 'select', 'addSelection', 'removeSelection']
const SELECTION_COMMANDS = ['select', 'addSelection', 'removeSelection']
const SELECTION_PREFIX = /^(label|value|index|id)=/
const MAX_PARAMETER_NAME_LENGTH = 40
// autocomplete tokens that qualify a field rather than name it
const AUTOCOMPLETE_QUALIFIERS = ['on', 'off', 'shipping', 'billing', 'home', 'work', 'mobile', 'fax', 'pager', 'webauthn']

/**
 * Splits a line value into a fixed prefix and the part a parameter may
 * replace, e.g. `label=Paris` for `select` becomes `label=` + `Paris`.
 *
 * @param command the line's command
 * @param value the line's value
 */
export function splitParameterizableValue(
  command: string,
  value: unknown
): { prefix: string; value: string } {
  const text = typeof value === 'string' ? value : ''
  if (SELECTION_COMMANDS.includes(command)) {
    const match = text.match(SELECTION_PREFIX)
    if (match) return { prefix: match[0], value: text.slice(match[0].length) }
  }
  return { prefix: '', value: text }
}

/**
 * Turns arbitrary text (a field name, label or locator) into a valid
 * parameter name, or '' if nothing usable remains.
 *
 * @param text the source text
 */
export function toParameterName(text: string | null | undefined): string {
  if (!text) return ''
  let name = String(text)
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!name) return ''
  if (/^[0-9]/.test(name)) name = `_${name}`
  return name.slice(0, MAX_PARAMETER_NAME_LENGTH).replace(/-+$/, '')
}

const autocompleteName = (autocomplete: string | undefined) => {
  if (!autocomplete) return ''
  const token = autocomplete
    .split(/\s+/)
    .filter(t => t && !t.startsWith('section-') && !AUTOCOMPLETE_QUALIFIERS.includes(t))
    .pop()
  if (token === 'current-password' || token === 'new-password') return 'password'
  return toParameterName(token)
}

const locatorName = (target: Target) => {
  if (!Array.isArray(target)) return ''
  const locator = target
    .map(entry => (Array.isArray(entry) ? entry[0] : entry))
    .find((l): l is string => typeof l === 'string' && /^(id|name)=/.test(l))
  return locator ? toParameterName(locator.replace(/^(id|name)=/, '')) : ''
}

/**
 * Suggests a parameter type from the recorded field context.
 *
 * @param context the line's field context
 */
export function suggestParameterType(context: FieldContext = {}): ParameterType {
  switch (context.fieldType) {
    case 'date':
      return 'date'
    case 'datetime-local':
      return 'datetime'
    case 'checkbox':
      return 'boolean'
    case 'number': {
      const step = context.step || ''
      return step === 'any' || step.includes('.') ? 'float' : 'int'
    }
    default:
      return 'string'
  }
}

/**
 * Suggests one parameter for each line with a typed or selected value,
 * named from the field (autocomplete, name/id, label, then locator) and
 * typed from its input type, and one for each argument of a nested function
 * call, named and typed like the called function's parameter. Names are
 * unique within the suggestions.
 *
 * @param steps the items that will form the function
 * @param functionsById definitions by ID, for nested calls
 */
export function suggestParameters(
  steps: RecordingItem[],
  functionsById: Map<string, FunctionDefinition> = new Map()
): ParameterSuggestion[] {
  const used = new Set<string>()
  const suggestions: ParameterSuggestion[] = []
  const uniqueName = (base: string) => {
    let name = base
    for (let n = 2; used.has(name); n++) name = `${base}${n}`
    used.add(name)
    return name
  }
  steps.forEach((step, stepIndex) => {
    if (isFunctionItem(step)) {
      const fn = functionsById.get(step.functionId)
      const args = step.arguments || {}
      ;((fn && fn.parameters) || []).forEach(parameter => {
        const value = args[parameter.name]
        if (typeof value !== 'string' || !value) return
        suggestions.push({
          stepIndex,
          argument: parameter.name,
          name: uniqueName(parameter.name),
          // Saved definitions only ever hold types picked from PARAMETER_TYPES
          type: (parameter.type || 'string') as ParameterType,
          value,
          prefix: '',
        })
      })
      return
    }
    if (!PARAMETERIZABLE_COMMANDS.includes(step.command)) return
    const { prefix, value } = splitParameterizableValue(step.command, step.value)
    if (!value) return
    const context = step.context || {}
    const base =
      [
        autocompleteName(context.autocomplete),
        toParameterName(context.fieldName),
        toParameterName((context.label || '').toLowerCase()),
        locatorName(step.target),
      ].find(Boolean) || 'value'
    suggestions.push({
      stepIndex,
      name: uniqueName(base),
      type: suggestParameterType(context),
      value,
      prefix,
    })
  })
  return suggestions
}

/**
 * Builds a function's steps and parameters from the selected items and the
 * parameters confirmed in the modal. Linked parameters replace their line's
 * value (or a nested call's argument) with `$name` and take the recorded
 * value as their value; other `$` text matching a declared name is escaped
 * so it stays literal.
 *
 * @param steps the selected items
 * @param parameters confirmed parameters, each optionally linked to the
 * value it replaces
 */
export function linkParameters(
  steps: RecordingItem[],
  parameters: DraftParameter[]
): { steps: RecordingItem[]; parameters: ParameterWithValue[] } {
  const names = parameters.map(p => p.name)
  const links = new Map<string, string>()
  const resultParameters = parameters.map(({ link, ...parameter }): ParameterWithValue => {
    if (!link) return parameter
    const key = link.argument ? `${link.stepIndex}:${link.argument}` : `${link.stepIndex}`
    links.set(key, `${link.prefix || ''}$${parameter.name}`)
    return { ...parameter, value: link.value }
  })
  const resultSteps = steps.map((step, index): RecordingItem => {
    if (isFunctionItem(step)) {
      const args: CallArguments = {}
      const source = step.arguments || {}
      Object.keys(source).forEach(argument => {
        const key = `${index}:${argument}`
        args[argument] = links.get(key) ?? escapeParameterReferences(source[argument], names)
      })
      return { ...step, arguments: args }
    }
    const linked = links.get(`${index}`)
    if (linked !== undefined) return { ...step, value: linked }
    return { ...step, value: escapeParameterReferences(step.value, names) }
  })
  return { steps: resultSteps, parameters: resultParameters }
}

/**
 * Applies edits to an existing function's parameters to its lines: renamed
 * parameters update their `$references`, and removed parameters with a value
 * are replaced by that value as literal text.
 *
 * @param steps the function's lines
 * @param previous the parameters before editing
 * @param next the edited parameters, each with `originalName` when it
 * existed before
 */
export function applyParameterEdits(
  steps: RecordingItem[],
  previous: ParameterWithValue[],
  next: DraftParameter[]
): { steps: RecordingItem[]; parameters: ParameterWithValue[] } {
  const renames = new Map<string, string>()
  next.forEach(p => {
    if (p.originalName) renames.set(p.originalName, p.name)
  })
  const removed = previous.filter(p => !renames.has(p.name))
  const nextNames = next.map(p => p.name)
  const previousNames = previous.map(p => p.name)
  // Literal text matching a name that is only now declared must stay literal
  const newNames = nextNames.filter(name => !previousNames.includes(name))
  const replacer = (name: string): string | null => {
    if (!previousNames.includes(name)) return `\\$${name}`
    const renamed = renames.get(name)
    if (renamed !== undefined) return `$${renamed}`
    const gone = removed.find(p => p.name === name)
    if (gone && typeof gone.value === 'string') {
      return escapeParameterReferences(gone.value, nextNames)
    }
    return null
  }
  const resultSteps = steps.map(step =>
    mapItemValues(step, value =>
      replaceParameterReferences(value, [...previousNames, ...newNames], replacer)
    )
  )
  const resultParameters = next.map(({ originalName, ...parameter }): ParameterWithValue => {
    const before = previous.find(p => p.name === originalName)
    return before && typeof before.value === 'string'
      ? { ...parameter, value: before.value }
      : parameter
  })
  return { steps: resultSteps, parameters: resultParameters }
}

/**
 * Validates and normalizes a function draft from the function modal.
 *
 * @param draft the function as entered
 * @returns the errors found and the normalized draft
 */
export function validateFunctionDraft(draft: FunctionDraft): {
  errors: string[]
  value: { name: string; description?: string; parameters: DraftParameter[] }
} {
  const errors: string[] = []
  const name = draft.name.trim()
  if (!name) {
    errors.push('Function name is required.')
  } else if (!isValidIdentifier(name)) {
    errors.push(
      'Function name must start with a letter or _ and contain only letters, digits or _.'
    )
  }

  const seen = new Set<string>()
  const parameters = draft.parameters.map((parameter, index) => {
    const parameterName = parameter.name.trim()
    const type = parameter.type.trim()
    const label = `Parameter ${index + 1}`
    if (!parameterName) {
      errors.push(`${label} needs a name.`)
    } else if (!isValidParameterName(parameterName)) {
      errors.push(
        `${label} name "${parameterName}" must start with a letter or _, use only letters, digits, _ or -, and not end with -.`
      )
    } else if (seen.has(parameterName)) {
      errors.push(`Parameter "${parameterName}" is defined more than once.`)
    }
    seen.add(parameterName)
    const result: DraftParameter = type ? { name: parameterName, type } : { name: parameterName }
    // Carry the modal's bookkeeping through to linkParameters/applyParameterEdits
    if (parameter.link) result.link = parameter.link
    if (parameter.originalName) result.originalName = parameter.originalName
    return result
  })

  const value: { name: string; description?: string; parameters: DraftParameter[] } = {
    name,
    parameters,
  }
  if (typeof draft.description === 'string') value.description = draft.description.trim()
  return { errors, value }
}

const referencedNames = (steps: RecordingItem[], names: string[]) => {
  const found = new Set<string>()
  steps.forEach(step => {
    const values = isFunctionItem(step) ? Object.values(step.arguments || {}) : [step.value]
    values.forEach(value =>
      parseParameterReferences(value, names).forEach(segment => {
        if (segment.ref !== undefined) found.add(segment.ref)
      })
    )
  })
  return found
}

const updateCalls = (
  items: RecordingItem[],
  functionId: string,
  update: (call: FunctionCall) => FunctionCall
): RecordingItem[] =>
  items.map(item => (isFunctionItem(item) && item.functionId === functionId ? update(item) : item))

/**
 * Applies an edit of a function definition everywhere it is used. Renamed
 * parameters update the definition's `$references` and every call's
 * arguments. A removed parameter that the definition's steps use is replaced
 * by its value, which every call must agree on (and no other function may
 * pass it on), since the definition is shared by all calls.
 *
 * @param state the recording's items, functions and copied items
 * @param functionId the edited definition
 * @param edit the edited name, description and parameters
 */
export function editFunctionDefinition(
  state: FunctionState,
  functionId: string,
  edit: { name: string; description?: string; parameters: DraftParameter[] }
): { error: string } | FunctionState {
  const fn = state.functions.find(f => f.id === functionId)
  if (!fn) return { error: 'Function not found.' }
  const renames = new Map<string, string>()
  edit.parameters.forEach(p => {
    if (p.originalName) renames.set(p.originalName, p.name)
  })
  const removed = fn.parameters.filter(p => !renames.has(p.name)).map(p => p.name)
  const used = referencedNames(fn.steps, fn.parameters.map(p => p.name))

  const callsOf = (items: RecordingItem[]) =>
    items.filter(
      (item): item is FunctionCall => isFunctionItem(item) && item.functionId === functionId
    )
  const topLevelCalls = [...callsOf(state.items), ...callsOf(state.copied)]
  const nested = state.functions.filter(other => callsOf(other.steps).length > 0)

  const previous: ParameterWithValue[] = []
  for (const parameter of fn.parameters) {
    if (!removed.includes(parameter.name) || !used.has(parameter.name)) {
      previous.push(parameter)
      continue
    }
    const passedOn = nested.find(other =>
      callsOf(other.steps).some(call => (call.arguments || {})[parameter.name])
    )
    if (passedOn) {
      return {
        error: `Parameter "${parameter.name}" can't be removed: ${passedOn.name} passes it a value.`,
      }
    }
    const values = Array.from(
      new Set(
        topLevelCalls
          .map(call => (call.arguments || {})[parameter.name])
          .filter(value => typeof value === 'string')
      )
    )
    if (values.length > 1) {
      return {
        error: `Parameter "${parameter.name}" can't be removed: its uses give it different values.`,
      }
    }
    previous.push(values.length ? { ...parameter, value: values[0] } : parameter)
  }

  const edited = applyParameterEdits(fn.steps, previous, edit.parameters)
  const updateCall = (call: FunctionCall): FunctionCall => {
    const args: CallArguments = {}
    const source = call.arguments || {}
    Object.keys(source).forEach(name => {
      if (removed.includes(name)) return
      args[renames.get(name) || name] = source[name]
    })
    return { ...call, arguments: args }
  }
  const functions = state.functions.map((other): FunctionDefinition => {
    if (other.id === functionId) {
      return {
        ...other,
        name: edit.name,
        description:
          typeof edit.description === 'string' ? edit.description : other.description || '',
        parameters: edited.parameters.map(({ value, ...parameter }) => parameter),
        steps: updateCalls(edited.steps, functionId, updateCall),
      }
    }
    return { ...other, steps: updateCalls(other.steps, functionId, updateCall) }
  })
  return {
    items: updateCalls(state.items, functionId, updateCall),
    functions,
    copied: updateCalls(state.copied, functionId, updateCall),
  }
}
