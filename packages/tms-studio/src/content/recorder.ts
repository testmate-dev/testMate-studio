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
//
// Derived from Selenium IDE (https://github.com/SeleniumHQ/selenium-ide),
// packages/side-recorder/src/content/recorder.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.

import browser from 'webextension-polyfill'
import type { Runtime } from 'webextension-polyfill'
import {handlers, observers} from './record-handlers'
import type {RecordEventHandler, ObserverEntry} from './record-handlers'
import {attach, detach} from './prompt-injector'
import LocatorBuilders, {elementFor, resetPageCache} from './locator-builders'
import {FormCommitWatcher, getFieldContext, resolveField} from './form-context'
import {addMessageListener, asMessage} from '../common/messages'
import type {BackgroundMessage, ContentMessage} from '../common/messages'
import type {FieldContext, Target} from '../common/types'

const BUTTON_CLICK_COMMANDS = ['click', 'clickAt']
const GROUP_LOCATOR_ORDER = [
	'id',
	'name',
	'css:data-attr',
	'xpath:attributes',
	'xpath:idRelative',
	'xpath:position',
]

/** A form field being typed into, as the handlers read it. */
type InputField = HTMLInputElement

/** What the event handlers remember between events while recording. */
export interface RecordingState {
	typeTarget?: InputField
	typeLock: number
	focusTarget: InputField | null
	focusValue: string | null
	tempValue: string | null
	preventType: boolean
	preventClickTwice: boolean
	preventClick: boolean
	enterTarget: InputField | null
	enterValue: string | null
	tabCheck: EventTarget | null
}

/** A message the page script posts to the content script. */
interface PageScriptMessage {
	direction?: string
	action?: string
	id?: unknown
	args: {handle?: string; sessionId?: string; frameLocation?: string}
}

type SendResponse = (response?: unknown) => void

export default class Recorder {
	window: Window
	eventListeners: Record<string, EventListener[]>
	mutationObservers: Record<string, MutationObserver>
	attached: boolean
	recordingState: RecordingState
	frameLocation: string
	inputTypes: string[]
	locatorBuilders: LocatorBuilders
	formCommitWatcher: FormCommitWatcher

	/** Event handlers by event key (`C_` + event name for the capture phase). */
	static eventHandlers: Record<string, RecordEventHandler[]> = {}
	/** Mutation observer callbacks and what they observe, by name. */
	static mutationObservers: Record<string, {callback: ObserverEntry[1]; config: MutationObserverInit}> = {}
	static inputTypes = ['text', 'password', 'file', 'datetime', 'datetime-local', 'date', 'month', 'time', 'week', 'number', 'range', 'email', 'url', 'search', 'tel', 'color',]

	constructor(window: Window) {
		this.window = window
		this.eventListeners = {}
		this.mutationObservers = {}
		this.attached = false
		// Filled in by attach()
		this.recordingState = {} as RecordingState
		this.frameLocation = ''
		this.inputTypes = Recorder.inputTypes
		this.locatorBuilders = new LocatorBuilders(window)
		this.buildGroupLocator = this.buildGroupLocator.bind(this)
		this.formCommitWatcher = new FormCommitWatcher(window, commit => {
			const message: ContentMessage = {formCommit: true, ...commit}
			browser.runtime.sendMessage(message).catch(() => {
			})
		}, container => {
			// Its submit handler is an event of its own
			resetPageCache()
			return this.buildGroupLocator(container)
		})
		this.recalculateFrameLocation = this.recalculateFrameLocation.bind(this)
		this.attachRecorderHandler = this.attachRecorderHandler.bind(this)
		this.detachRecorderHandler = this.detachRecorderHandler.bind(this)
		this.setWindowHandle = this.setWindowHandle.bind(this)

		this.window.addEventListener('message', this.setWindowHandle)
		this.window.addEventListener('message', this.setActiveContext)
		addMessageListener(this.recalculateFrameLocation)
		addMessageListener(this.attachRecorderHandler)
		addMessageListener(this.detachRecorderHandler)

		const attachRecorderRequest: ContentMessage = {attachRecorderRequest: true}
		browser.runtime
			.sendMessage(attachRecorderRequest)
			.then(shouldAttach => {
				if (shouldAttach) {
					this.addRecorderTracingAttribute()
					this.attach()
				}
			})
			.catch(() => {
			})

		// runs in the content script of each frame
		// e.g., once on load
		;(async () => {
			await this.getFrameLocation()
		})()
	}

	/**
	 * Registers an event handler for every recorder.
	 *
	 * @param handlerName the command the handler records
	 * @param eventName the DOM event it handles
	 * @param handler called with the recorder as `this`
	 * @param options whether to listen in the capture phase
	 */
	static addEventHandler(handlerName: string, eventName: string, handler: RecordEventHandler, options?: boolean) {
		;(handler as RecordEventHandler & {handlerName?: string}).handlerName = handlerName
		if (!options) options = false
		let key = options ? 'C_' + eventName : eventName
		if (!this.eventHandlers[key]) {
			this.eventHandlers[key] = []
		}
		this.eventHandlers[key].push(handler)
	}

	/**
	 * @param observerName the observer's name
	 * @param callback invoked with the Recorder instance as `this`
	 * @param config what to observe
	 */
	static addMutationObserver(observerName: string, callback: ObserverEntry[1], config: MutationObserverInit) {
		// Observers are created per instance in attach() so the callback can be
		// bound to the recorder; a static MutationObserver would bind `this` to
		// the observer and break `this.record`.
		this.mutationObservers[observerName] = {callback, config}
	}

	addRecorderTracingAttribute() {
		this.window.document.body.setAttribute('data-side-attach-once-loaded', '')
	}

	attachRecorderHandler(rawMessage: unknown, _sender: Runtime.MessageSender, sendResponse: SendResponse) {
		const message = asMessage<BackgroundMessage>(rawMessage)
		if (message && message.attachRecorder) {
			this.attach()
			sendResponse(true)
		}
	}

	detachRecorderHandler(rawMessage: unknown, _sender: Runtime.MessageSender, sendResponse: SendResponse) {
		const message = asMessage<BackgroundMessage>(rawMessage)
		if (message && message.detachRecorder) {
			this.detach()
			sendResponse(true)
		}
	}

	/* record */
	record(command: string, target: Target, value: string, insertBeforeLastCommand?: boolean, actualFrameLocation?: string) {
		const context = this.getContext(target)
		const message: ContentMessage = {
			command: command,
			target: target,
			value: value,
			context: context,
			insertBeforeLastCommand: insertBeforeLastCommand,
			frameLocation: actualFrameLocation !== undefined ? actualFrameLocation : this.frameLocation,
		}
		return browser.runtime
			.sendMessage(message)
			.then(response => {
				// After the line is sent, so the background sees it before the commit
				if (BUTTON_CLICK_COMMANDS.includes(command)) this.formCommitWatcher.buttonClicked(context)
				return response
			})
			.catch(() => {
				this.detach()
			})
	}

	/**
	 * Describes the element a recorded line targets, found again from the
	 * line's first locator. Best-effort: lines without an element target, or
	 * whose element is already gone, get no context.
	 *
	 * @param target the recorded target: [[locator, strategy], ...] or a string
	 */
	getContext(target: Target): FieldContext | undefined {
		if (!Array.isArray(target) || !target.length || !Array.isArray(target[0])) {
			return undefined
		}
		try {
			// The element the locators were built for, unless the page has
			// dropped it since; finding it again from a locator can mean a
			// search of the whole page
			const built = elementFor(target)
			const element = built && built.isConnected ? built : this.locatorBuilders.findElement(target[0][0])
			if (!element || element.nodeType !== 1) return undefined
			const context = getFieldContext(element, this.buildGroupLocator)
			this.formCommitWatcher.track(resolveField(element), context)
			return context
		} catch (e) {
			return undefined
		}
	}

	/**
	 * @param container a form or field container
	 * @returns its locator, or '' if none could be built
	 */
	buildGroupLocator(container: Element): string {
		// Prefer locators that describe the container itself over css:finder,
		// which on utility-class pages (Tailwind) gives keys like css=.gap-8
		// that change as the page changes
		// Only the strategies it picks from are built, not all of them
		const found = this.locatorBuilders.buildFirst(container, GROUP_LOCATOR_ORDER)
		if (found) return found[0]
		const locators = this.locatorBuilders.buildAll(container)
		return locators.length ? locators[0][0] : ''
	}

	setWindowHandle(event: MessageEvent<PageScriptMessage | null>) {
		const data = event.data
		if (data && data.direction === 'from-page-script' && data.action === 'set-handle') {
			const message: ContentMessage = {
				setWindowHandle: true, handle: data.args.handle, sessionId: data.args.sessionId,
			}
			browser.runtime
				.sendMessage(message)
				.then(() => {
					;(event.source as Window | null)?.postMessage({
						id: data.id, direction: 'from-content-script',
					}, '*')
				})
		}
	}

	setActiveContext(event: MessageEvent<PageScriptMessage | null>) {
		const data = event.data
		if (data && data.direction === 'from-page-script' && data.action === 'set-frame') {
			const message: ContentMessage = {
				setActiveContext: true,
				frameLocation: data.args.frameLocation,
				sessionId: data.args.sessionId,
			}
			browser.runtime
				.sendMessage(message)
				.then(() => {
					;(event.source as Window | null)?.postMessage({
						id: data.id, direction: 'from-content-script',
					}, '*')
				})
		}
	}

	/**
	 * @param eventKey an event name, prefixed with `C_` for the capture phase
	 */
	parseEventKey(eventKey: string): {eventName: string; capture: boolean} {
		if (eventKey.match(/^C_/)) {
			return {eventName: eventKey.substring(2), capture: true}
		} else {
			return {eventName: eventKey, capture: false}
		}
	}

	attach() {
		if (!this.attached) {
			for (let eventKey in Recorder.eventHandlers) {
				const eventInfo = this.parseEventKey(eventKey)
				const eventName = eventInfo.eventName
				const capture = eventInfo.capture

				const handlers = Recorder.eventHandlers[eventKey]
				this.eventListeners[eventKey] = []
				for (let i = 0; i < handlers.length; i++) {
					// Keep the listener so detach() can remove the same reference.
					// Each event starts with fresh page-wide lookups.
					const handler = handlers[i]
					const listener = (event: Event) => {
						resetPageCache()
						return handler.call(this, event)
					}
					this.window.document.addEventListener(eventName, listener, capture)
					this.eventListeners[eventKey].push(listener)
				}
			}
			for (let observerName in Recorder.mutationObservers) {
				const {callback, config} = Recorder.mutationObservers[observerName]
				const observer = new MutationObserver(mutations => {
					resetPageCache()
					callback.call(this, mutations)
				})
				observer.observe(this.window.document.body, config)
				this.mutationObservers[observerName] = observer
			}
			this.attached = true
			this.recordingState = {
				typeTarget: undefined,
				typeLock: 0,
				focusTarget: null,
				focusValue: null,
				tempValue: null,
				preventType: false,
				preventClickTwice: false,
				preventClick: false,
				enterTarget: null,
				enterValue: null,
				tabCheck: null,
			}
			attachInputListeners(this.recordingState, this.window)
			attach(this.record.bind(this))
			this.formCommitWatcher.attach()
		}
	}

	detach() {
		for (let eventKey in this.eventListeners) {
			const eventInfo = this.parseEventKey(eventKey)
			const eventName = eventInfo.eventName
			const capture = eventInfo.capture
			for (let i = 0; i < this.eventListeners[eventKey].length; i++) {
				this.window.document.removeEventListener(eventName, this.eventListeners[eventKey][i], capture)
			}
		}
		for (let observerName in this.mutationObservers) {
			this.mutationObservers[observerName].disconnect()
		}
		this.mutationObservers = {}
		this.eventListeners = {}
		this.attached = false
		detachInputListeners(this.recordingState, this.window)
		this.formCommitWatcher.detach()
		detach()
	}

	// set frame id
	getFrameLocation() {
		let currentWindow = this.window
		let currentParentWindow

		while (currentWindow !== this.window.top) {
			currentParentWindow = currentWindow.parent
			if (!currentParentWindow.frames.length) {
				break
			}

			for (let idx = 0; idx < currentParentWindow.frames.length; idx++) {
				const frame = currentParentWindow.frames[idx]

				if (frame === currentWindow) {
					this.frameLocation = ':' + this.frameLocation
					currentWindow = currentParentWindow
					break
				}
			}
		}
		this.frameLocation = 'root' + this.frameLocation
		const message: ContentMessage = {frameLocation: this.frameLocation}
		return browser.runtime
			.sendMessage(message)
			.catch(() => {
			})
	}

	recalculateFrameLocation(rawMessage: unknown, _sender: Runtime.MessageSender, sendResponse: SendResponse): true | undefined {
		const message = asMessage<BackgroundMessage>(rawMessage)
		if (message && message.recalculateFrameLocation) {
			;(async () => {
				this.frameLocation = ''
				await this.getFrameLocation()
				sendResponse(true)
			})()
			return true
		}
	}
}

handlers.forEach(handler => {
	Recorder.addEventHandler(...handler)
})

observers.forEach(observer => {
	Recorder.addMutationObserver(...observer)
})

function updateInputElementsOfRelevantType(action: (input: HTMLInputElement) => void, win: Window) {
	let inp = win.document.getElementsByTagName('input')
	for (let i = 0; i < inp.length; i++) {
		if (Recorder.inputTypes.indexOf(inp[i].type) >= 0) {
			action(inp[i])
		}
	}
}

function focusEvent(recordingState: RecordingState, event: Event) {
	const focusTarget = event.target as InputField
	recordingState.focusTarget = focusTarget
	recordingState.focusValue = focusTarget.value
	recordingState.tempValue = recordingState.focusValue
	recordingState.preventType = false
}

function blurEvent(recordingState: RecordingState) {
	recordingState.focusTarget = null
	recordingState.focusValue = null
	recordingState.tempValue = null
}

function attachInputListeners(recordingState: RecordingState, win: Window) {
	updateInputElementsOfRelevantType(input => {
		input.addEventListener('focus', focusEvent.bind(null, recordingState))
		input.addEventListener('blur', blurEvent.bind(null, recordingState))
	}, win)
}

function detachInputListeners(recordingState: RecordingState, win: Window) {
	updateInputElementsOfRelevantType(input => {
		input.removeEventListener('focus', focusEvent.bind(null, recordingState))
		input.removeEventListener('blur', blurEvent.bind(null, recordingState))
	}, win)
}
