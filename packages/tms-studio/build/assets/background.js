(function webpackUniversalModuleDefinition(root, factory) {
	if(typeof exports === 'object' && typeof module === 'object')
		module.exports = factory();
	else if(typeof define === 'function' && define.amd)
		define([], factory);
	else {
		var a = factory();
		for(var i in a) (typeof exports === 'object' ? exports : root)[i] = a[i];
	}
})(self, () => {
return /******/ (() => { // webpackBootstrap
/******/ 	var __webpack_modules__ = ({

/***/ "../../../node_modules/after/index.js"
/*!********************************************!*\
  !*** ../../../node_modules/after/index.js ***!
  \********************************************/
(module) {

module.exports = after

function after(count, callback, err_cb) {
    var bail = false
    err_cb = err_cb || noop
    proxy.count = count

    return (count === 0) ? callback() : proxy

    function proxy(err, result) {
        if (proxy.count <= 0) {
            throw new Error('after called too many times')
        }
        --proxy.count

        // after first error, rest are passed to err_cb
        if (err) {
            bail = true
            callback(err)
            // future error callbacks will go to error handler
            callback = err_cb
        } else if (proxy.count === 0 && !bail) {
            callback(null, result)
        }
    }
}

function noop() {}


/***/ },

/***/ "../../../node_modules/arraybuffer.slice/index.js"
/*!********************************************************!*\
  !*** ../../../node_modules/arraybuffer.slice/index.js ***!
  \********************************************************/
(module) {

/**
 * An abstraction for slicing an arraybuffer even when
 * ArrayBuffer.prototype.slice is not supported
 *
 * @api public
 */

module.exports = function(arraybuffer, start, end) {
  var bytes = arraybuffer.byteLength;
  start = start || 0;
  end = end || bytes;

  if (arraybuffer.slice) { return arraybuffer.slice(start, end); }

  if (start < 0) { start += bytes; }
  if (end < 0) { end += bytes; }
  if (end > bytes) { end = bytes; }

  if (start >= bytes || start >= end || bytes === 0) {
    return new ArrayBuffer(0);
  }

  var abv = new Uint8Array(arraybuffer);
  var result = new Uint8Array(end - start);
  for (var i = start, ii = 0; i < end; i++, ii++) {
    result[ii] = abv[i];
  }
  return result.buffer;
};


/***/ },

/***/ "./background/edit-history.ts"
/*!************************************!*\
  !*** ./background/edit-history.ts ***!
  \************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   HISTORY_LIMIT: () => (/* binding */ HISTORY_LIMIT),
/* harmony export */   "default": () => (/* binding */ EditHistory),
/* harmony export */   diffItems: () => (/* binding */ diffItems)
/* harmony export */ });
// Copyright 2026 testMate
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//   http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
// Undo and redo for the recording (TMD-15)
/** The part of the studio's state that undo and redo restore. *//**
 * One change, kept as the run of items it replaced rather than a copy of the
 * whole recording: the history is saved to storage on every recorded line.
 *//** The history as saved in storage. *//** Changes kept; the oldest are dropped past this. */const HISTORY_LIMIT=100;// Collapsing a function only changes how it is shown, so it is not an edit
const comparable=item=>{if(item.type!=='function')return JSON.stringify(item);const{collapsed:_collapsed,...rest}=item;return JSON.stringify(rest);};const sameItem=(a,b)=>a===b||comparable(a)===comparable(b);const sameFunctions=(a,b)=>a.length===b.length&&a.every((fn,i)=>fn===b[i]||JSON.stringify(fn)===JSON.stringify(b[i]));/**
 * Finds the run of items that changed between two recordings.
 *
 * @returns the run's start and its length before and after, or null when
 * the items are the same
 */function diffItems(prev,next){let start=0;const shorter=Math.min(prev.length,next.length);while(start<shorter&&sameItem(prev[start],next[start]))start++;if(start===prev.length&&start===next.length)return null;let prevEnd=prev.length;let nextEnd=next.length;while(prevEnd>start&&nextEnd>start&&sameItem(prev[prevEnd-1],next[nextEnd-1])){prevEnd--;nextEnd--;}return{start,removed:prevEnd-start,inserted:nextEnd-start};}const isEntry=value=>{if(!value||typeof value!=='object')return false;const entry=value;return typeof entry.label==='string'&&typeof entry.start==='number'&&entry.start>=0&&Array.isArray(entry.before)&&Array.isArray(entry.after)&&(entry.functionsBefore===undefined||Array.isArray(entry.functionsBefore))&&(entry.functionsAfter===undefined||Array.isArray(entry.functionsAfter));};/**
 * The recording's undo and redo stacks. Every change to the recording goes
 * through {@link EditHistory#record}, so each entry's run lines up with the
 * recording it is undone or redone on.
 */class EditHistory{undoStack=[];redoStack=[];/**
   * Adds a change to the history and forgets anything undone before it.
   *
   * @param label what the change did, e.g. "Delete line"
   * @param prev the state before the change
   * @param next the state after it
   * @returns whether the change was an edit (and so was added)
   */record(label,prev,next){const diff=diffItems(prev.items,next.items);const functionsChanged=!sameFunctions(prev.functions,next.functions);if(!diff&&!functionsChanged)return false;const start=diff?diff.start:0;const entry={label,start,before:diff?prev.items.slice(start,start+diff.removed):[],after:diff?next.items.slice(start,start+diff.inserted):[]};if(functionsChanged){entry.functionsBefore=prev.functions.slice();entry.functionsAfter=next.functions.slice();}this.undoStack.push(entry);if(this.undoStack.length>HISTORY_LIMIT)this.undoStack.shift();this.redoStack=[];return true;}/**
   * Undoes the latest change.
   *
   * @returns the state before it, or null when there is nothing to undo (or
   * the history no longer lines up with the recording, which resets it)
   */undo(current){const entry=this.undoStack.pop();if(!entry)return null;const state=this.apply(current,entry.start,entry.after,entry.before,entry.functionsBefore);if(state)this.redoStack.push(entry);return state;}/** Redoes the latest undone change; see {@link EditHistory#undo}. */redo(current){const entry=this.redoStack.pop();if(!entry)return null;const state=this.apply(current,entry.start,entry.before,entry.after,entry.functionsAfter);if(state)this.undoStack.push(entry);return state;}apply(current,start,expected,replacement,functions){const run=current.items.slice(start,start+expected.length);if(run.length!==expected.length||!run.every((item,i)=>sameItem(item,expected[i]))){// Something changed the recording without going through the history
this.reset();return null;}return{items:[...current.items.slice(0,start),...replacement,...current.items.slice(start+expected.length)],functions:functions?functions.slice():current.functions.slice()};}/** @returns whether undo and redo are possible, and what they would do */status(){const undo=this.undoStack[this.undoStack.length-1];const redo=this.redoStack[this.redoStack.length-1];return{canUndo:!!undo,canRedo:!!redo,undoLabel:undo?undo.label:null,redoLabel:redo?redo.label:null};}reset(){this.undoStack=[];this.redoStack=[];}serialize(){return{undo:this.undoStack.slice(),redo:this.redoStack.slice()};}/** Restores a saved history, leaving out entries that are not valid. */restore(state){const entries=value=>(Array.isArray(value)?value:[]).filter(isEntry).slice(-HISTORY_LIMIT);this.undoStack=entries(state&&state.undo);this.redoStack=entries(state&&state.redo);}}

/***/ },

/***/ "./background/recorder.ts"
/*!********************************!*\
  !*** ./background/recorder.ts ***!
  \********************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (/* binding */ BackgroundRecorder)
/* harmony export */ });
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! webextension-polyfill */ "../../../node_modules/webextension-polyfill/dist/browser-polyfill.js");
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0__);
/* harmony import */ var _common_messages__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ../common/messages */ "./common/messages.ts");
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
// packages/side-recorder/src/background/recorder.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.
/** Records a line. *//** The attachment state as plain data. *//** A message handler before it is wrapped by rebind(). *//** The tab a message came from, when it has one. */const senderTab=sender=>sender&&sender.tab&&sender.tab.id!=undefined?sender.tab:null;class BackgroundRecorder{constructor(windowSession,record,recordOpensWindow,hasRecorded){// The only way to know if a tab is recordable is to assume it is, and verify it sends a record
// In order to do that we need to optimistically attach the recorder to all tabs, and try to
// remove it, even if it's in a priviledged tab
this.windowSession=windowSession;this.lastAttachedTabId=undefined;this.lastActivatedTabId=undefined;this.isAttaching=false;this.attached=false;this.record=record;this.recordOpensWindow=recordOpensWindow;this.hasRecorded=hasRecorded;this.isRestored=true;this.ready=Promise.resolve();this.rebind();// Listeners are registered once, synchronously: an MV3 background woken
// by an event only receives it if the listener was added at startup.
// The handlers ignore events unless a recording is attached.
if((webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default())&&(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().runtime)&&(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().runtime).onMessage){(0,_common_messages__WEBPACK_IMPORTED_MODULE_1__.addMessageListener)(this.attachRecorderRequestHandler);(0,_common_messages__WEBPACK_IMPORTED_MODULE_1__.addMessageListener)(this.setWindowHandleHandler);(0,_common_messages__WEBPACK_IMPORTED_MODULE_1__.addMessageListener)(this.setActiveContext);(0,_common_messages__WEBPACK_IMPORTED_MODULE_1__.addMessageListener)(this.addCommandMessageHandler);}if((webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default())&&(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs)&&(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().windows)&&(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().webNavigation)){webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.onActivated.addListener(this.tabsOnActivatedHandler);webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().windows.onFocusChanged.addListener(this.windowsOnFocusChangedHandler);webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.onRemoved.addListener(this.tabsOnRemovedHandler);webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().webNavigation.onCreatedNavigationTarget.addListener(this.webNavigationOnCreatedNavigationTargetHandler);}}/**
   * Holds back event handling until the background has restored its saved
   * state, so events that wake an unloaded background see the recording.
   *
   * @param restored promise that settles once state has been restored
   */waitUntilRestored(restored){this.isRestored=false;const markRestored=()=>{this.isRestored=true;};this.ready=restored.then(markRestored,markRestored);}/**
   * @returns the attachment state as plain data
   */serialize(){return{attached:this.attached,sessionId:this.sessionId,lastAttachedTabId:this.lastAttachedTabId,lastActivatedTabId:this.lastActivatedTabId};}/**
   * @param state a value previously returned by serialize()
   */restore(state){if(!state)return;this.attached=!!state.attached;this.sessionId=state.sessionId;this.lastAttachedTabId=state.lastAttachedTabId;this.lastActivatedTabId=state.lastActivatedTabId;}/** The window handles of the tabs in the current recording, by tab ID. */get sessionTabs(){return this.sessionId===undefined?undefined:this.windowSession.openedTabIds[this.sessionId];}async attachToTab(tabId){let attached=false;const message={attachRecorder:true};for(let attempt=0;attempt<10;attempt++){try{await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.sendMessage(tabId,message);attached=true;break;}catch(e){await new Promise(resolve=>setTimeout(resolve,200));}}if(!attached){throw new Error('Recorder content script not available in target tab.');}}async detachFromTab(tabId){const message={detachRecorder:true};await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.sendMessage(tabId,message).catch(()=>{// the tab was deleted during the test, ignoring
});}async reattachToTab(tabId){if(tabId!==this.lastAttachedTabId){if(this.lastAttachedTabId&&this.lastAttachedTabId!==tabId){await this.detachFromTab(this.lastAttachedTabId);}try{await this.attachToTab(tabId);}catch(e){// tab was created by onCreatedNavigationTarget
// its not in ready state, but we know it will
// bootstrap once it is ready
// so we set the last attached tabId anyway
}this.lastAttachedTabId=tabId;}}// TODO: rename method
tabsOnActivatedHandler(activeInfo){this.lastActivatedTabId=activeInfo.tabId;const sessionId=this.sessionId;if(!sessionId){return;}const sessionTabs=this.windowSession.openedTabIds[sessionId];if(!sessionTabs){return;}if(this.doesTabBelongToRecording(activeInfo.tabId)){this.reattachToTab(activeInfo.tabId);}// Because event listener is so fast that selectWindow command is added
// before other commands like clicking a link to browse in new tab.
// Delay a little time to add command in order.
setTimeout(()=>{if(this.windowSession.currentUsedTabId[sessionId]===activeInfo.tabId&&this.windowSession.currentUsedWindowId[sessionId]===activeInfo.windowId)return;// If no command has been recorded, ignore selectWindow command
// until the user has select a starting page to record the commands
if(!this.hasRecorded())return;// Ignore all unknown tabs, the activated tab may not derived from
// other opened tabs, or it may managed by other SideeX panels
if(sessionTabs[activeInfo.tabId]==undefined)return;// Tab information has existed, add selectWindow command
this.windowSession.currentUsedTabId[sessionId]=activeInfo.tabId;this.windowSession.currentUsedWindowId[sessionId]=activeInfo.windowId;this.windowSession.currentUsedFrameLocation[sessionId]='root';this.record('selectWindow',[[`handle=\${${sessionTabs[activeInfo.tabId]}}`]],'');},150);}windowsOnFocusChangedHandler(windowId){const sessionId=this.sessionId;if(!sessionId){return;}if(!this.windowSession.openedTabIds[sessionId]){return;}if(windowId===(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().windows).WINDOW_ID_NONE){// In some Linux window managers, WINDOW_ID_NONE will be listened before switching
// See MDN reference :
// https://developer.mozilla.org/en-US/Add-ons/WebExtensions/API/windows/onFocusChanged
return;}webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.query({windowId:windowId,active:true}).then(tabs=>{const tab=tabs[0];this.lastActivatedTabId=tab.id;if(tab.id!==undefined&&this.windowSession.openedTabIds[sessionId]&&this.doesTabBelongToRecording(tab.id)){this.reattachToTab(tab.id);}});// If the activated window is the same as the last, just do nothing
// selectWindow command will be handled by tabs.onActivated listener
// if there also has a event of switching a activated tab
if(this.windowSession.currentUsedWindowId[sessionId]===windowId)return;webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.query({windowId:windowId,active:true}).then(tabs=>{const tab=tabs[0];if(!tab||tab.id===undefined||this.isPrivilegedPage(tab.url)){return;}// The activated tab is not the same as the last
if(tab.id!==this.windowSession.currentUsedTabId[sessionId]){// If no command has been recorded, ignore selectWindow command
// until the user has select a starting page to record commands
if(!this.hasRecorded())return;// Ignore all unknown tabs, the activated tab may not derived from
// other opened tabs, or it may managed by other SideeX panels
const sessionTabs=this.windowSession.openedTabIds[sessionId];if(sessionTabs[tab.id]==undefined)return;// Tab information has existed, add selectWindow command
this.windowSession.currentUsedWindowId[sessionId]=windowId;this.windowSession.currentUsedTabId[sessionId]=tab.id;this.windowSession.currentUsedFrameLocation[sessionId]='root';this.record('selectWindow',[[`handle=\${${sessionTabs[tab.id]}}`]],'');}});}tabsOnRemovedHandler(tabId,_removeInfo){const sessionId=this.sessionId;if(!sessionId){return;}const sessionTabs=this.windowSession.openedTabIds[sessionId];if(!sessionTabs){return;}if(sessionTabs[tabId]!=undefined){const currentTabId=this.windowSession.currentUsedTabId[sessionId];if(currentTabId!==tabId){this.record('selectWindow',[[`handle=\${${sessionTabs[tabId]}}`]],'');this.record('close','','');this.record('selectWindow',[[`handle=\${${currentTabId===undefined?undefined:sessionTabs[currentTabId]}}`]],'');}else{this.record('close','','');}delete sessionTabs[tabId];this.windowSession.currentUsedFrameLocation[sessionId]='root';}}webNavigationOnCreatedNavigationTargetHandler(details){// we can't necessarily know that this will indicate a tab being
// activated, and we hope tabs.onActivated will get called for us
const sessionTabs=this.sessionTabs;if(!this.sessionId||!sessionTabs)return;if(sessionTabs[details.sourceTabId]!=undefined){const handle=`win${Math.floor(Math.random()*10000)}`;sessionTabs[details.tabId]=handle;this.recordOpensWindow(handle);// Not in every browser's event, despite the type
const windowId=details.windowId;if(windowId!=undefined){this.windowSession.setOpenedWindow(windowId);}else{// Google Chrome does not support windowId.
// Retrieve windowId from tab information.
webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.get(details.tabId).then(tabInfo=>{if(tabInfo.windowId!==undefined)this.windowSession.setOpenedWindow(tabInfo.windowId);});}this.windowSession.openedTabCount[this.sessionId]++;if(this.lastAttachedTabId!==this.lastActivatedTabId&&this.lastActivatedTabId===details.tabId){this.reattachToTab(details.tabId);}}}attachRecorderRequestHandler(message,sender,sendResponse){if(message.attachRecorderRequest){const tab=senderTab(sender);if(!tab){return sendResponse(false);}if(this.doesTabBelongToRecording(tab.id)){return sendResponse(this.attached);}return sendResponse(false);}}setWindowHandleHandler(message,sender,sendResponse){if(message.setWindowHandle){const tab=senderTab(sender);const{sessionId,handle}=message;if(!tab||sessionId===undefined||handle===undefined){return sendResponse(false);}if(!this.windowSession.openedTabIds[sessionId]){this.initSession(tab,sessionId);}this.windowSession.openedTabIds[sessionId][tab.id]=handle;if(tab.windowId!=undefined){this.windowSession.setOpenedWindow(tab.windowId);}else{// Google Chrome does not support windowId.
// Retrieve windowId from tab information.
webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.get(tab.id).then(tabInfo=>{if(tabInfo.windowId!==undefined)this.windowSession.setOpenedWindow(tabInfo.windowId);});}this.windowSession.openedTabCount[sessionId]++;return sendResponse(true);}}setActiveContext(message,sender,sendResponse){if(message.setActiveContext){const tab=senderTab(sender);const{sessionId,frameLocation}=message;if(!tab||sessionId===undefined||frameLocation===undefined){return sendResponse(false);}this.windowSession.currentUsedFrameLocation[sessionId]=frameLocation;this.windowSession.currentUsedTabId[sessionId]=tab.id;if(tab.windowId!=undefined){this.windowSession.currentUsedWindowId[sessionId]=tab.windowId;}else{// Google Chrome does not support windowId.
// Retrieve windowId from tab information.
webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.get(tab.id).then(tabInfo=>{this.windowSession.currentUsedWindowId[sessionId]=tabInfo.windowId;});}return sendResponse(true);}}addCommandMessageHandler(message,sender,sendResponse){if(!this.attached&&!this.isAttaching)return;const tab=senderTab(sender);if(!tab)return;if(message.frameRemoved){const reply={recalculateFrameLocation:true};webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.sendMessage(tab.id,reply);return sendResponse(true);}if(!message.command||tab.windowId===undefined||this.windowSession.openedWindowIds[tab.windowId]==undefined){return;}sendResponse(true);if(!this.hasRecorded()){this.record('open',tab.url||'','');}const sessionId=this.sessionId;const sessionTabs=this.sessionTabs;if(!sessionId||!sessionTabs||sessionTabs[tab.id]==undefined)return;if(this.windowSession.currentUsedTabId[sessionId]!=tab.id){this.windowSession.currentUsedTabId[sessionId]=tab.id;this.windowSession.currentUsedWindowId[sessionId]=tab.windowId;this.windowSession.currentUsedFrameLocation[sessionId]='root';this.record('selectWindow',[[`handle=\${${sessionTabs[tab.id]}}`]],'');}const frameLocation=message.frameLocation||'root';if(frameLocation!==this.windowSession.currentUsedFrameLocation[sessionId]){let newFrameLevels=frameLocation.split(':');let oldFrameLevels=this.windowSession.currentUsedFrameLocation[sessionId].split(':');while(oldFrameLevels.length>newFrameLevels.length){this.record('selectFrame','relative=parent','');oldFrameLevels.pop();}while(oldFrameLevels.length!=0&&oldFrameLevels[oldFrameLevels.length-1]!=newFrameLevels[oldFrameLevels.length-1]){this.record('selectFrame','relative=parent','');oldFrameLevels.pop();}while(oldFrameLevels.length<newFrameLevels.length){this.record('selectFrame','index='+newFrameLevels[oldFrameLevels.length],'');oldFrameLevels.push(newFrameLevels[oldFrameLevels.length]);}this.windowSession.currentUsedFrameLocation[sessionId]=frameLocation;}const target=message.target??'';const value=message.value??'';this.sendRecordNotification(tab.id,message.command,target,value);this.record(message.command,target,value,message.insertBeforeLastCommand,message.context);}sendRecordNotification(tabId,command,target,value){const message={recordNotification:true,command,target,value};webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.sendMessage(tabId,message,{frameId:0}).catch(()=>{});}isPrivilegedPage(url){if(!url)return false;if(url.substr(0,13)=='moz-extension'||url.substr(0,16)=='chrome-extension'){return true;}return false;}rebind(){// Tab and window events: wait for restored state, then only act while
// a recording is attached
const whileRecording=handler=>(...args)=>this.ready.then(()=>{if(this.attached||this.isAttaching)return handler.apply(this,args);});// Messages: answered immediately once restored; before that, the reply is
// delivered through the returned promise after restoration
const afterRestore=(isRelevant,handler)=>(rawMessage,sender,sendResponse)=>{const message=(0,_common_messages__WEBPACK_IMPORTED_MODULE_1__.asMessage)(rawMessage);if(!message||!isRelevant(message))return;if(this.isRestored)return handler.call(this,message,sender,sendResponse);return this.ready.then(()=>new Promise(resolve=>{const result=handler.call(this,message,sender,resolve);if(result!==true)resolve(result);}));};this.tabsOnActivatedHandler=whileRecording(this.tabsOnActivatedHandler);this.windowsOnFocusChangedHandler=whileRecording(this.windowsOnFocusChangedHandler);this.tabsOnRemovedHandler=whileRecording(this.tabsOnRemovedHandler);this.webNavigationOnCreatedNavigationTargetHandler=whileRecording(this.webNavigationOnCreatedNavigationTargetHandler);this.setWindowHandleHandler=afterRestore(m=>m.setWindowHandle,this.setWindowHandleHandler);this.setActiveContext=afterRestore(m=>m.setActiveContext,this.setActiveContext);this.addCommandMessageHandler=afterRestore(m=>m.command||m.frameRemoved,this.addCommandMessageHandler);this.attachRecorderRequestHandler=afterRestore(m=>m.attachRecorderRequest,this.attachRecorderRequestHandler);}async attach(sessionId){if(this.attached||this.isAttaching){return;}try{this.isAttaching=true;this.sessionId=sessionId;await this.attachToExistingRecording();this.attached=true;this.isAttaching=false;}catch(err){this.isAttaching=false;throw err;}}async attachWithTab(sessionId,tab){if(this.attached||this.isAttaching){return;}if(tab.id===undefined)throw new Error('The recording tab has no ID.');try{this.isAttaching=true;this.sessionId=sessionId;this.lastAttachedTabId=tab.id;this.initSession(tab,sessionId);this.windowSession.openedTabCount[sessionId]=1;await this.attachToTab(tab.id);this.attached=true;this.isAttaching=false;}catch(err){this.isAttaching=false;throw err;}}async detach(){if(!this.attached){return;}if(this.lastAttachedTabId!==undefined)await this.detachFromTab(this.lastAttachedTabId);this.lastAttachedTabId=undefined;this.attached=false;}// this will attempt to connect to a previous recording
// else it will create a new window for recording
async attachToExistingRecording(){const sessionId=this.sessionId;if(!sessionId)throw new Error('No recording session to attach to.');const windowId=this.windowSession.currentUsedWindowId[sessionId];if(windowId){// test was recorded before and has a dedicated window
const win=await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().windows.update(windowId,{focused:true});const tab=(await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.query({windowId:win.id,active:true}))[0];this.windowSession.currentUsedTabId[sessionId]=tab.id;if(tab.id!==undefined)this.reattachToTab(tab.id);}else if(this.windowSession.generalUseLastPlayedTestCaseId===sessionId){// the last played test was the one the user wishes to record now
this.windowSession.dedicateGeneralUseSession(sessionId);const dedicatedWindowId=this.windowSession.currentUsedWindowId[sessionId];if(dedicatedWindowId!==undefined){await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().windows.update(dedicatedWindowId,{focused:true});}}else{// the test was never recorded before, nor it was the last test ran
const tabId=await this.getRecordingWindow();await this.attachToTab(tabId);}}/** Starts the session in the first normal window's active tab. */async getRecordingWindow(){const windows=await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().windows.getAll({populate:true,windowTypes:['normal']});const win=windows[0];const tab=win&&win.tabs&&win.tabs.find(tab=>tab.active);if(!tab||tab.id===undefined||!this.sessionId){throw new Error('No window to record in.');}this.lastAttachedTabId=tab.id;this.initSession(tab,this.sessionId);this.windowSession.openedTabCount[this.sessionId]=1;return tab.id;}initSession(tab,sessionId){if(tab.windowId!==undefined)this.windowSession.setOpenedWindow(tab.windowId);this.windowSession.openedTabIds[sessionId]={};this.windowSession.currentUsedFrameLocation[sessionId]='root';this.windowSession.currentUsedTabId[sessionId]=tab.id;this.windowSession.currentUsedWindowId[sessionId]=tab.windowId;if(tab.id!==undefined)this.windowSession.openedTabIds[sessionId][tab.id]='root';this.windowSession.openedTabCount[sessionId]=0;}doesTabBelongToRecording(tabId){const sessionTabs=this.sessionTabs;return!!sessionTabs&&Object.keys(sessionTabs).includes(`${tabId}`);}}

/***/ },

/***/ "./background/select.ts"
/*!******************************!*\
  !*** ./background/select.ts ***!
  \******************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   cancelSelect: () => (/* binding */ cancelSelect),
/* harmony export */   select: () => (/* binding */ select)
/* harmony export */ });
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! webextension-polyfill */ "../../../node_modules/webextension-polyfill/dist/browser-polyfill.js");
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0__);
/* harmony import */ var _common_messages__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ../common/messages */ "./common/messages.ts");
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
// packages/side-recorder/src/background/select.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.
let selecting=null;function select(tabId){return new Promise((res,rej)=>{;(async()=>{if(selecting){await disableSelect();selecting.rej(new Error('Different call for selection sent'));// eslint-disable-next-line require-atomic-updates
selecting=null;}const message={action:'select',selecting:true};await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.sendMessage(tabId,message);// eslint-disable-next-line require-atomic-updates
selecting={tabId,res,rej};})();});}async function cancelSelect(){if(selecting){await disableSelect();// eslint-disable-next-line require-atomic-updates
selecting=null;}}async function disableSelect(){if(!selecting)return;const message={action:'select',selecting:false};await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.sendMessage(selecting.tabId,message).catch(()=>{});}(0,_common_messages__WEBPACK_IMPORTED_MODULE_1__.addMessageListener)((rawMessage,sender,sendResponse)=>{const message=(0,_common_messages__WEBPACK_IMPORTED_MODULE_1__.asMessage)(rawMessage);if(!message)return;if(selecting&&message.action==='select'){const current=selecting;disableSelect().then(()=>{if(message.selectTarget){current.res(message.target);}else{current.rej(new Error('Locator selection cancelled'));}selecting=null;sendResponse(true);});return true;}else if(selecting&&message.attachSelectorRequest){if(sender.tab&&sender.tab.id===selecting.tabId){sendResponse({shouldAttach:true});}else{sendResponse({shouldAttach:false});}}});

/***/ },

/***/ "./background/suggestion-engine.ts"
/*!*****************************************!*\
  !*** ./background/suggestion-engine.ts ***!
  \*****************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (/* binding */ SuggestionEngine)
/* harmony export */ });
/* harmony import */ var _common_function_model__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ../common/function-model */ "./common/function-model.ts");
/* harmony import */ var _common_form_detection__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ../common/form-detection */ "./common/form-detection.ts");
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
/** A suggestion before it gets an ID and fingerprint. *//** What the engine saves between background restarts. *//**
 * Decides which "turn these lines into a function" suggestion the studio
 * shows. There is at most one at a time:
 * - `form` (TMD-11): a form was filled in and committed
 * - `match` (TMD-12): the latest lines are another use of an existing function
 * - `wrap` (TMD-12): the same functions keep being called in the same order
 *
 * Dismissed suggestions are not offered again in this recording. Everything
 * is scoped to the current recording.
 */class SuggestionEngine{suggestion=null;dismissed=new Set();constructor(){this.reset();}reset(){this.suggestion=null;this.dismissed=new Set();}serialize(){return{suggestion:this.suggestion,dismissed:Array.from(this.dismissed)};}restore(state){if(!state)return;this.suggestion=state.suggestion||null;this.dismissed=new Set(Array.isArray(state.dismissed)?state.dismissed:[]);}/**
   * After a line is recorded: offer to replace the latest lines with an
   * existing function they match.
   *
   * @returns {boolean} whether the suggestion changed
   */afterRecord(items,functions){const match=(0,_common_function_model__WEBPACK_IMPORTED_MODULE_0__.findTrailingMatch)(items,functions);return match?this.offerMatch(items,match):false;}/**
   * After a form was submitted, the page navigated, or the filled fields
   * disappeared.
   *
   * @param trigger 'submit', 'removed', 'navigation' or 'click'
   * @param groupKey the committed form's group, if known
   * @returns {boolean} whether the suggestion changed
   */afterCommit(items,functions,{trigger,groupKey}={}){const run=(0,_common_form_detection__WEBPACK_IMPORTED_MODULE_1__.detectFormRun)(items,{groupKey});if(!run)return false;const match=(0,_common_function_model__WEBPACK_IMPORTED_MODULE_0__.findRangeMatch)(items,run.start,run.end,functions);if(match)return this.offerMatch(items,match);if(run.fillCount<2||(0,_common_form_detection__WEBPACK_IMPORTED_MODULE_1__.scoreFormRun)(run,trigger)<_common_form_detection__WEBPACK_IMPORTED_MODULE_1__.FORM_SCORE_THRESHOLD)return false;return this.offer(items,{kind:'form',start:run.start,end:run.end,name:(0,_common_form_detection__WEBPACK_IMPORTED_MODULE_1__.suggestFunctionName)(items.slice(run.start,run.end+1),run.groupLabel),groupLabel:run.groupLabel,signature:(0,_common_form_detection__WEBPACK_IMPORTED_MODULE_1__.formRunSignature)(items,run)});}/**
   * After the lines were edited in the studio: drop a suggestion whose lines
   * changed, and look for functions that keep being called together.
   *
   * @returns {boolean} whether the suggestion changed
   */afterReplace(items,functions){let changed=false;if(this.suggestion&&!this.isCurrent(items)){this.suggestion=null;changed=true;}if(!this.suggestion){const repeated=(0,_common_function_model__WEBPACK_IMPORTED_MODULE_0__.findRepeatedCalls)(items,functions,signature=>this.dismissed.has(signature));if(repeated)changed=this.offer(items,{kind:'wrap',...repeated})||changed;}return changed;}/**
   * @param id the suggestion's ID
   * @param outcome 'dismissed' (not offered again) or 'accepted'
   * @returns {boolean} whether the suggestion changed
   */resolve(id,outcome){if(!this.suggestion||this.suggestion.id!==id)return false;if(outcome==='dismissed')this.dismissed.add(this.suggestion.signature);this.suggestion=null;return true;}isCurrent(items){if(!this.suggestion)return false;const{start,end,fingerprint}=this.suggestion;return end<items.length&&(0,_common_function_model__WEBPACK_IMPORTED_MODULE_0__.fingerprintRange)(items,start,end)===fingerprint;}offerMatch(items,match){return this.offer(items,{kind:'match',...match,// Declining a match declines that function for the rest of the recording
signature:`match:${match.functionId}`});}offer(items,suggestion){if(this.dismissed.has(suggestion.signature))return false;const current=this.suggestion;if(current&&current.signature===suggestion.signature&&current.start===suggestion.start&&current.end===suggestion.end){return false;}this.suggestion={...suggestion,id:(0,_common_function_model__WEBPACK_IMPORTED_MODULE_0__.createId)('sg'),fingerprint:(0,_common_function_model__WEBPACK_IMPORTED_MODULE_0__.fingerprintRange)(items,suggestion.start,suggestion.end)};return true;}}

/***/ },

/***/ "./background/window-session.ts"
/*!**************************************!*\
  !*** ./background/window-session.ts ***!
  \**************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (/* binding */ WindowSession)
/* harmony export */ });
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! webextension-polyfill */ "../../../node_modules/webextension-polyfill/dist/browser-polyfill.js");
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0__);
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
// packages/side-recorder/src/background/window-session.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.
/** A recording session's ID, or the identifier for general playback. *//** Values kept per session. *//** The recording bookkeeping as plain data. */class WindowSession{/** tabs opened during the session: tab ID -> window handle */constructor(){// tabs opened during IDE session
this.openedTabIds={};// number of tabs opened during IDE session (for select window #)
this.openedTabCount={};// windows opened during IDE session
this.openedWindowIds={};this.currentUsedTabId={};this.currentUsedWindowId={};this.currentUsedFrameLocation={};// window to use for general playback (not dedicated to a specific test)
this.generalUsePlayingWindowId=undefined;this.generalUseIdentifier=Symbol('GENERAL_USE_IDENTIFIER');// the last test case id that was played back using the general use window
this.generalUseLastPlayedTestCaseId=undefined;}/**
   * The recording bookkeeping as plain data, so it can be saved and restored
   * when an MV3 background (Chrome's service worker, Firefox's event page) is
   * unloaded while idle. Playback-only state is not included.
   */serialize(){return{openedTabIds:this.openedTabIds,openedTabCount:this.openedTabCount,openedWindowIds:this.openedWindowIds,currentUsedTabId:this.currentUsedTabId,currentUsedWindowId:this.currentUsedWindowId,currentUsedFrameLocation:this.currentUsedFrameLocation};}/**
   * @param state a value previously returned by serialize()
   */restore(state){if(!state)return;const keys=Object.keys(this.serialize());keys.forEach(key=>{const value=state[key];// Saved by serialize(), so each value has the shape of its property
if(value&&typeof value==='object')Object.assign(this,{[key]:value});});}// set window as opened in the session
setOpenedWindow(windowId){this.openedWindowIds[windowId]=true;}getTabIdsByIdentifier(identifier){return Object.keys(this.openedTabIds[identifier]).map(i=>parseInt(i));}// dedicates all the general used tabs to a specific identifier
dedicateGeneralUseSession(identifier){this.openedTabIds[identifier]=this.openedTabIds[this.generalUseIdentifier];delete this.openedTabIds[this.generalUseIdentifier];this.openedTabCount[identifier]=this.openedTabCount[this.generalUseIdentifier];delete this.openedTabCount[this.generalUseIdentifier];this.currentUsedTabId[identifier]=this.currentUsedTabId[this.generalUseIdentifier];delete this.currentUsedTabId[this.generalUseIdentifier];this.currentUsedWindowId[identifier]=this.currentUsedWindowId[this.generalUseIdentifier];delete this.currentUsedWindowId[this.generalUseIdentifier];this.currentUsedFrameLocation[identifier]=this.currentUsedFrameLocation[this.generalUseIdentifier];delete this.currentUsedFrameLocation[this.generalUseIdentifier];this.generalUseLastPlayedTestCaseId=undefined;}// removes all tabs from test case except the first one available
async removeSecondaryTabs(identifier){const tabsIds=this.getTabIdsByIdentifier(identifier);const tabs=[];for(let tabId of tabsIds){try{tabs.push(await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.get(tabId));}catch(e){// eslint-disable-line no-empty
}}if(tabs.length){// remove all tabs except the first in the window
const tabIds=tabs.map(tab=>tab.id).filter(id=>id!==undefined);await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().tabs.remove(tabIds.slice(1));this.currentUsedTabId[identifier]=tabIds[0];this.currentUsedFrameLocation[identifier]='root';this.openedTabCount[identifier]=1;this.openedTabIds[identifier]={[tabIds[0]]:'root'};}}async closeAllOpenedWindows(){const windowIds=Object.keys(this.openedWindowIds).map(id=>parseInt(id));for(let windowId of windowIds){await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().windows.remove(windowId);}this.openedWindowIds={};}async focusPlayingWindow(){if(this.generalUsePlayingWindowId===undefined)return;await webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().windows.update(this.generalUsePlayingWindowId,{focused:true});}}

/***/ },

/***/ "./common/form-detection.ts"
/*!**********************************!*\
  !*** ./common/form-detection.ts ***!
  \**********************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   COMMIT_TRIGGER_WEIGHTS: () => (/* binding */ COMMIT_TRIGGER_WEIGHTS),
/* harmony export */   FILL_COMMANDS: () => (/* binding */ FILL_COMMANDS),
/* harmony export */   FORM_SCORE_THRESHOLD: () => (/* binding */ FORM_SCORE_THRESHOLD),
/* harmony export */   detectFormRun: () => (/* binding */ detectFormRun),
/* harmony export */   formRunSignature: () => (/* binding */ formRunSignature),
/* harmony export */   isCommitLine: () => (/* binding */ isCommitLine),
/* harmony export */   scoreFormRun: () => (/* binding */ scoreFormRun),
/* harmony export */   suggestFunctionName: () => (/* binding */ suggestFunctionName)
/* harmony export */ });
/* harmony import */ var _function_model__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ./function-model */ "./common/function-model.ts");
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
// TMD-11: recognises a run of recorded lines that fill in and commit one form
// (no DOM; runs in the background on the recorded lines' field context).
/** A run of lines that fill in one form, found by detectFormRun. */// Commands that put a value into a field
const FILL_COMMANDS=['type','editContent','select','addSelection','removeSelection','check','uncheck'];const CLICK_COMMANDS=['click','clickAt','doubleClick','doubleClickAt','submit'];// What closed the run, and how strongly that says "form finished"
const COMMIT_TRIGGER_WEIGHTS={submit:3,removed:2,navigation:2,// A button that isn't a form submit: weaker, as it may not finish the form
click:2};const STRONG_GROUP_KINDS=['form','fieldset','dialog'];const FORM_SCORE_THRESHOLD=5;const MAX_NAME_LENGTH=40;const contextOf=item=>item&&!(0,_function_model__WEBPACK_IMPORTED_MODULE_0__.isFunctionItem)(item)&&item.context||{};const isFillLine=item=>!(0,_function_model__WEBPACK_IMPORTED_MODULE_0__.isFunctionItem)(item)&&FILL_COMMANDS.includes(item.command)&&contextOf(item).isFillable!==false;/**
 * @param item a recording item
 * @returns whether the line commits a form: a click on a button,
 * or Enter. Clicks on labels, hint text or links don't. Lines recorded
 * before buttons were flagged fall back to "a click on anything but a field".
 */function isCommitLine(item){if(!item||(0,_function_model__WEBPACK_IMPORTED_MODULE_0__.isFunctionItem)(item))return false;if(item.command==='sendKeys'){return typeof item.value==='string'&&item.value.includes('KEY_ENTER');}if(!CLICK_COMMANDS.includes(item.command))return false;const context=contextOf(item);if(typeof context.isButton==='boolean')return context.isButton;return context.isFillable!==true;}const lastFillIndex=lines=>{for(let i=lines.length-1;i>=0;i--)if(isFillLine(lines[i]))return i;return-1;};const autocompleteTokens=context=>(context.autocomplete||'').split(/\s+/).filter(token=>token&&token!=='on'&&token!=='off');/**
 * Finds the run of lines that fill in one form: consecutive top-level lines
 * sharing a group (form or container), ending with the group's last line and
 * starting after its previous commit. Lines inside functions never take part.
 *
 * @param items recording items
 * @param options.groupKey the group to look for; by default the group of the
 * last filled field
 * @returns the run's range and the signals found in it
 */function detectFormRun(items,{groupKey}={}){let floor=0;for(let i=items.length-1;i>=0;i--){if((0,_function_model__WEBPACK_IMPORTED_MODULE_0__.isFunctionItem)(items[i])){floor=i+1;break;}}let key=groupKey;if(!key){for(let i=items.length-1;i>=floor&&!key;i--){if(isFillLine(items[i]))key=contextOf(items[i]).groupKey;}}if(!key)return null;let end=-1;for(let i=items.length-1;i>=floor;i--){if(contextOf(items[i]).groupKey===key){end=i;break;}}if(end<0)return null;// Walk back to the previous commit. Commit lines after the run's last
// filled field (the button click, then e.g. a mouseOver on it) belong to
// this run; a commit before a filled field ends an earlier one.
let start=end;let seenFill=isFillLine(items[end]);while(start-1>=floor&&contextOf(items[start-1]).groupKey===key){const previous=items[start-1];if(seenFill&&isCommitLine(previous))break;if(isFillLine(previous))seenFill=true;start--;}const lines=items.slice(start,end+1);const fillLines=lines.filter(isFillLine);const groupContext=contextOf(lines.find(line=>contextOf(line).groupLabel)||lines[0]);return{start,end,groupKey:key,groupKind:groupContext.groupKind||'',groupLabel:groupContext.groupLabel||'',fillCount:fillLines.length,hasPassword:fillLines.some(line=>{const context=contextOf(line);return context.fieldType==='password'||autocompleteTokens(context).some(token=>token.endsWith('password'));}),autocompleteCount:fillLines.filter(line=>autocompleteTokens(contextOf(line)).length>0).length,// A line after the commit (e.g. a mouseOver on the button) still counts
endsWithCommit:lines.slice(lastFillIndex(lines)+1).some(isCommitLine)};}/**
 * Scores how likely a run is a reusable form flow. Strong signals: a real
 * form/dialog, what closed the run, a password field. Medium signals: field
 * meaning (autocomplete), a commit line, and the number of fields.
 *
 * @param run a run from detectFormRun
 * @param trigger what closed the run: 'submit', 'removed', 'navigation' or
 * 'click'
 */function scoreFormRun(run,trigger){let score=STRONG_GROUP_KINDS.includes(run.groupKind)?2:1;score+=trigger&&COMMIT_TRIGGER_WEIGHTS[trigger]||0;if(run.hasPassword)score+=2;score+=Math.min(2,run.autocompleteCount);if(run.endsWithCommit)score+=1;if(run.fillCount>=3)score+=1;return score;}/**
 * @returns identifies a form run so a dismissed suggestion is not
 * offered again for the same form
 */function formRunSignature(items,run){const fields=items.slice(run.start,run.end+1).filter(isFillLine).map(line=>Array.isArray(line.target)&&Array.isArray(line.target[0])?line.target[0][0]:String(line.target)).sort();return`form:${run.groupKey}:${fields.join('|')}`;}const toIdentifier=text=>{const words=String(text||'').replace(/[^A-Za-z0-9]+/g,' ').trim().split(' ').filter(Boolean);if(!words.length)return'';const name=words.map((word,index)=>index===0?word.charAt(0).toLowerCase()+word.slice(1):word.charAt(0).toUpperCase()+word.slice(1)).join('').slice(0,MAX_NAME_LENGTH);return /^[A-Za-z_]/.test(name)?name:`_${name}`;};// Well-known flows, recognised from what the fields mean
const has=(tokens,...names)=>names.some(name=>tokens.has(name));/**
 * Suggests a function name for a form run: a well-known flow (login,
 * sign-up, search, payment, address) from the fields' meaning, otherwise the
 * form's heading or label, otherwise `fillForm`.
 *
 * @param lines the run's lines
 * @param groupLabel the form's label or heading
 */function suggestFunctionName(lines,groupLabel){const tokens=new Set();lines.filter(isFillLine).forEach(line=>{const context=contextOf(line);autocompleteTokens(context).forEach(token=>tokens.add(token));if(context.fieldType)tokens.add(`type:${context.fieldType}`);[context.fieldName,context.label].forEach(text=>{if(text&&/search/i.test(text))tokens.add('search');});});if(has(tokens,'new-password'))return'signUp';if(has(tokens,'current-password','type:password'))return'login';if(has(tokens,'cc-number','cc-exp','cc-csc','cc-name'))return'enterPayment';if(has(tokens,'type:search','search'))return'search';if(has(tokens,'street-address','address-line1','postal-code','address-level2')){return'enterAddress';}return toIdentifier(groupLabel)||'fillForm';}

/***/ },

/***/ "./common/function-model.ts"
/*!**********************************!*\
  !*** ./common/function-model.ts ***!
  \**********************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   bindArguments: () => (/* binding */ bindArguments),
/* harmony export */   callsFunction: () => (/* binding */ callsFunction),
/* harmony export */   createId: () => (/* binding */ createId),
/* harmony export */   escapeParameterReferences: () => (/* binding */ escapeParameterReferences),
/* harmony export */   expandItems: () => (/* binding */ expandItems),
/* harmony export */   findOccurrences: () => (/* binding */ findOccurrences),
/* harmony export */   findRangeMatch: () => (/* binding */ findRangeMatch),
/* harmony export */   findRepeatedCalls: () => (/* binding */ findRepeatedCalls),
/* harmony export */   findTrailingMatch: () => (/* binding */ findTrailingMatch),
/* harmony export */   fingerprintRange: () => (/* binding */ fingerprintRange),
/* harmony export */   indexFunctions: () => (/* binding */ indexFunctions),
/* harmony export */   isFunctionItem: () => (/* binding */ isFunctionItem),
/* harmony export */   mapItemValues: () => (/* binding */ mapItemValues),
/* harmony export */   matchFunction: () => (/* binding */ matchFunction),
/* harmony export */   matchSequence: () => (/* binding */ matchSequence),
/* harmony export */   matchTemplate: () => (/* binding */ matchTemplate),
/* harmony export */   migrateLegacyFunctions: () => (/* binding */ migrateLegacyFunctions),
/* harmony export */   parameterNames: () => (/* binding */ parameterNames),
/* harmony export */   parseParameterReferences: () => (/* binding */ parseParameterReferences),
/* harmony export */   reachableFunctions: () => (/* binding */ reachableFunctions),
/* harmony export */   replaceParameterReferences: () => (/* binding */ replaceParameterReferences),
/* harmony export */   targetsSimilar: () => (/* binding */ targetsSimilar)
/* harmony export */ });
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
// The studio's function model, shared by the background and the UI (no DOM).
//
// A recording is a list of items. Each item is either a recorded line
// ({command, target, value, ...}) or a call to a function:
//   { type: 'function', id, functionId, collapsed, arguments: {name: value} }
// Function definitions live in the recording's function library:
//   { id, name, description, parameters: [{name, type?}], steps: [item, ...] }
// A definition's steps may themselves call other functions, whose arguments
// may reference the outer function's parameters as `$name`.
const MAX_DEPTH=20;/** Function definitions by ID. *//** A segment of text: a parameter reference, or literal text. *//** Parameter values implied by matching items against a function. *//** Where a function's steps were found among the recording's items. *//** A sequence of calls that keeps appearing in the same order. *//**
 * @param item a recording item
 * @returns whether the item is a function call
 */function isFunctionItem(item){return!!item&&item.type==='function';}/**
 * Creates a unique ID, e.g. `fn-…` for definitions and `call-…` for calls.
 *
 * @param prefix the ID prefix
 */function createId(prefix='fn'){return`${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;}/**
 * @param functions function definitions
 * @returns definitions by ID
 */function indexFunctions(functions){return new Map((functions||[]).map(fn=>[fn.id,fn]));}/**
 * @param fn a function definition
 * @returns its parameter names
 */function parameterNames(fn){return(fn&&fn.parameters||[]).map(p=>p.name);}/**
 * Splits text into literal text and PHP-style parameter references (`$name`).
 * Only declared names are references, the longest declared name wins
 * (`$user-admin` is `user-admin` if declared, else `user` + `-admin`), and
 * `\$` is a literal dollar sign.
 *
 * @param text the text to parse
 * @param names declared parameter names
 * @returns segments; literal segments carry the unescaped text and the text
 * as written
 */function parseParameterReferences(text,names){const source=typeof text==='string'?text:'';const longestFirst=[...names].sort((a,b)=>b.length-a.length);const segments=[];let literal='';let raw='';const flush=()=>{if(raw)segments.push({literal,raw});literal='';raw='';};for(let i=0;i<source.length;i++){if(source[i]==='\\'&&source[i+1]==='$'){literal+='$';raw+='\\$';i++;continue;}if(source[i]==='$'){const name=longestFirst.find(candidate=>source.startsWith(candidate,i+1));if(name){flush();segments.push({ref:name});i+=name.length;continue;}}literal+=source[i];raw+=source[i];}flush();return segments;}/**
 * Replaces parameter references (`$name`) in text. `\$` is left as written.
 * Values that aren't text are returned unchanged.
 *
 * @param text the text
 * @param names declared parameter names
 * @param replacer called with each referenced name; returns the replacement,
 * or null/undefined to keep the reference as is
 */function replaceParameterReferences(text,names,replacer){if(typeof text!=='string'||!names.length)return text;return parseParameterReferences(text,names).map(segment=>{if(segment.ref===undefined)return segment.raw;const replacement=replacer(segment.ref);return replacement==null?`$${segment.ref}`:replacement;}).join('');}/**
 * Escapes references to the given parameters so literal text such as a
 * typed "$email" is not later read as the `email` parameter.
 *
 * @param text the text
 * @param names declared parameter names
 */function escapeParameterReferences(text,names){return replaceParameterReferences(text,names,name=>`\\$${name}`);}/**
 * Applies a mapping to every value an item holds: a line's value, or each of
 * a call's arguments.
 *
 * @param item a recording item
 * @param mapper function from a value to its new value
 * @returns a new item
 */function mapItemValues(item,mapper){if(isFunctionItem(item)){const args={};const source=item.arguments||{};Object.keys(source).forEach(name=>{args[name]=mapper(source[name]);});return{...item,arguments:args};}return{...item,value:mapper(item.value)};}/**
 * Fills a definition's item with a call's values: each `$name` the call has
 * a value for is replaced by it; references without a value stay as they
 * are.
 *
 * @param item one of the definition's items (a line or a nested call)
 * @param fn the called definition
 * @param args the call's arguments, by parameter name
 * @returns a new item
 */function bindArguments(item,fn,args={}){const names=parameterNames(fn);return mapItemValues(item,value=>replaceParameterReferences(value,names,name=>typeof args[name]==='string'&&args[name]!==''?args[name]:null));}/**
 * Expands items into the recorded lines they stand for, replacing each
 * call's parameter references with its arguments.
 *
 * @param items recording items
 * @param functionsById definitions by ID
 * @returns recorded lines
 */function expandItems(items,functionsById,depth=0){const lines=[];(items||[]).forEach(item=>{if(!isFunctionItem(item)){lines.push(item);return;}const fn=functionsById.get(item.functionId);if(!fn||depth>=MAX_DEPTH)return;const names=parameterNames(fn);const args=item.arguments||{};expandItems(fn.steps,functionsById,depth+1).forEach(line=>{lines.push({...line,value:replaceParameterReferences(line.value,names,name=>typeof args[name]==='string'?args[name]:null)});});});return lines;}/**
 * @param functions function definitions
 * @param roots items whose calls are in use
 * @returns the definitions reachable from the roots, directly or through
 * other definitions, in library order
 */function reachableFunctions(functions,roots){const byId=indexFunctions(functions);const used=new Set();const visit=items=>(items||[]).forEach(item=>{if(!isFunctionItem(item)||used.has(item.functionId))return;const fn=byId.get(item.functionId);if(!fn)return;used.add(fn.id);visit(fn.steps);});visit(roots);return(functions||[]).filter(fn=>used.has(fn.id));}/**
 * @param fn a function definition
 * @param targetId a definition ID
 * @param functionsById definitions by ID
 * @returns whether fn calls targetId, directly or indirectly
 */function callsFunction(fn,targetId,functionsById,depth=0){if(!fn||depth>=MAX_DEPTH)return false;return(fn.steps||[]).some(item=>isFunctionItem(item)&&(item.functionId===targetId||callsFunction(functionsById.get(item.functionId),targetId,functionsById,depth+1)));}/** A function item saved before the library existed. */const isLegacyFunctionItem=item=>isFunctionItem(item)&&!item.functionId&&Array.isArray(item.steps);/**
 * Converts function items saved before the library existed (each holding its
 * own copy of its lines and parameter values) into a definition plus a call.
 *
 * @param items recording items
 * @param functions function definitions
 */function migrateLegacyFunctions(items,functions){const library=(functions||[]).slice();const migrated=(items||[]).map(item=>{if(!isLegacyFunctionItem(item))return item;const args={};const parameters=(item.parameters||[]).map(({value,...parameter})=>{if(typeof value==='string')args[parameter.name]=value;return parameter;});library.push({id:item.id,name:item.name,description:item.description||'',parameters,steps:item.steps});return{type:'function',id:createId('call'),functionId:item.id,collapsed:!!item.collapsed,arguments:args};});return{items:migrated,functions:library};}// === Matching ===
const escapeRegExp=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');/**
 * Matches text against a template that may reference parameters.
 *
 * @param template the template, e.g. `label=$city`
 * @param text the text to match, e.g. `label=Paris`
 * @param names declared parameter names
 * @returns the referenced parameters' values, e.g. `{city: 'Paris'}`, or
 * null if the text does not fit the template
 */function matchTemplate(template,text,names){const source=typeof text==='string'?text:'';const segments=parseParameterReferences(template,names);const refs=segments.flatMap(s=>s.ref===undefined?[]:[s.ref]);const pattern=segments.map(s=>s.ref!==undefined?'([\\s\\S]*?)':escapeRegExp(s.literal)).join('');const match=new RegExp(`^${pattern}$`).exec(source);if(!match)return null;const bindings={};for(let i=0;i<refs.length;i++){const value=match[i+1];if(refs[i]in bindings&&bindings[refs[i]]!==value)return null;bindings[refs[i]]=value;}return bindings;}const locatorsOf=target=>{if(Array.isArray(target)){return target.map(entry=>Array.isArray(entry)?entry[0]:entry).filter(locator=>typeof locator==='string'&&!!locator);}return typeof target==='string'&&target?[target]:[];};// Positions and generated IDs change between runs of the same form
const normalizeLocator=locator=>locator.replace(/\d+/g,'#');/**
 * @returns whether two recorded targets point at the same element: they
 * share a locator, or one that only differs in its numbers
 */function targetsSimilar(a,b){const first=locatorsOf(a);const second=locatorsOf(b);if(!first.length||!second.length)return first.length===second.length;if(first.some(locator=>second.includes(locator)))return true;const normalized=new Set(first.map(normalizeLocator));return second.some(locator=>normalized.has(normalizeLocator(locator)));}const mergeBindings=(into,from)=>{if(!from)return false;return Object.keys(from).every(name=>{if(name in into&&into[name]!==from[name])return false;into[name]=from[name];return true;});};/**
 * Matches recording items against a function's steps. Lines match when they
 * use the same command on a similar target and their value fits the step's
 * value; calls match when they call the same function with fitting
 * arguments.
 *
 * @param items recording items
 * @param templates the function's steps (or their expanded lines)
 * @param names the function's parameter names
 * @returns the parameter values the items imply, or null
 */function matchSequence(items,templates,names){if(!items.length||items.length!==templates.length)return null;const bindings={};for(let i=0;i<items.length;i++){const item=items[i];const template=templates[i];if(isFunctionItem(item)){if(!isFunctionItem(template))return null;if(item.functionId!==template.functionId)return null;const args=item.arguments||{};const templateArgs=template.arguments||{};const ok=Object.keys(templateArgs).every(name=>mergeBindings(bindings,matchTemplate(templateArgs[name],args[name],names)));if(!ok)return null;}else{if(isFunctionItem(template))return null;if(item.command!==template.command)return null;if(!targetsSimilar(item.target,template.target))return null;if(!mergeBindings(bindings,matchTemplate(template.value,item.value,names))){return null;}}}return bindings;}/**
 * Matches items against a function, either step for step or against the
 * lines its nested calls expand to.
 *
 * @returns the call's arguments, or null
 */function matchFunction(items,fn,functionsById){const names=parameterNames(fn);const direct=matchSequence(items,fn.steps||[],names);if(direct)return direct;if(!(fn.steps||[]).some(isFunctionItem))return null;return matchSequence(items,expandItems(fn.steps,functionsById),names);}const lengthsToTry=(fn,functionsById)=>{const lengths=new Set([(fn.steps||[]).length]);if((fn.steps||[]).some(isFunctionItem)){lengths.add(expandItems(fn.steps,functionsById).length);}return Array.from(lengths).filter(length=>length>=2);};/**
 * Finds the function the last recorded items are an instance of, preferring
 * the match covering the most items.
 *
 * @param items recording items
 * @param functions function definitions
 */function findTrailingMatch(items,functions){const byId=indexFunctions(functions);let best=null;(functions||[]).forEach(fn=>{lengthsToTry(fn,byId).forEach(length=>{const current=best;if(length>items.length||current&&current.end-current.start+1>=length)return;const start=items.length-length;const args=matchFunction(items.slice(start),fn,byId);if(args)best={functionId:fn.id,start,end:items.length-1,arguments:args};});});return best;}/**
 * Finds a function that the items in [start, end] are an instance of.
 */function findRangeMatch(items,start,end,functions){const byId=indexFunctions(functions);const range=items.slice(start,end+1);for(const fn of functions||[]){const args=matchFunction(range,fn,byId);if(args)return{functionId:fn.id,start,end,arguments:args};}return null;}/**
 * Finds other places where a function's steps appear as top-level items.
 *
 * @param items recording items
 * @param fn the function definition
 * @param functions all function definitions
 * @returns matches in order, not overlapping
 */function findOccurrences(items,fn,functions){const byId=indexFunctions(functions);const found=[];const lengths=lengthsToTry(fn,byId);for(let start=0;start<items.length;start++){for(const length of lengths){if(start+length>items.length)continue;const args=matchFunction(items.slice(start,start+length),fn,byId);if(args){found.push({start,end:start+length-1,arguments:args});start+=length-1;break;}}}return found;}/**
 * Finds a sequence of function calls that keeps appearing in the same order
 * and is not already a function of its own, so it can be offered for
 * wrapping into one function.
 *
 * @param items recording items
 * @param functions function definitions
 * @param isDismissed called with a sequence's signature
 * @returns the longest such sequence (then the most frequent); start/end are
 * its last occurrence
 */function findRepeatedCalls(items,functions,isDismissed=()=>false){const wrapped=new Set((functions||[]).filter(fn=>fn.steps.length>0&&fn.steps.every(isFunctionItem)).map(fn=>fn.steps.map(step=>step.functionId).join('>')));const starts=new Map();let runStart=-1;for(let i=0;i<=items.length;i++){if(i<items.length&&isFunctionItem(items[i])){if(runStart<0)runStart=i;continue;}if(runStart>=0){for(let length=2;length<=i-runStart;length++){for(let s=runStart;s+length<=i;s++){const key=items.slice(s,s+length).map(item=>item.functionId).join('>');const positions=starts.get(key)||[];positions.push(s);starts.set(key,positions);}}}runStart=-1;}let best=null;starts.forEach((positions,key)=>{const length=key.split('>').length;const separate=[];positions.forEach(position=>{if(!separate.length||position>=separate[separate.length-1]+length){separate.push(position);}});const signature=`wrap:${key}`;if(separate.length<2||wrapped.has(key)||isDismissed(signature))return;const last=separate[separate.length-1];const current=best;const better=!current||length>current.functionIds.length||length===current.functionIds.length&&separate.length>current.count||length===current.functionIds.length&&separate.length===current.count&&last>current.start;if(better){best={functionIds:key.split('>'),signature,count:separate.length,start:last,end:last+length-1};}});return best;}/**
 * @returns an identity for the items in [start, end], used to tell whether
 * they have changed since a suggestion was made
 */function fingerprintRange(items,start,end){return JSON.stringify(items.slice(start,end+1).map(item=>isFunctionItem(item)?['f',item.functionId,item.arguments||{}]:[item.command,item.target,item.value]));}

/***/ },

/***/ "./common/messages.ts"
/*!****************************!*\
  !*** ./common/messages.ts ***!
  \****************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   addMessageListener: () => (/* binding */ addMessageListener),
/* harmony export */   asMessage: () => (/* binding */ asMessage)
/* harmony export */ });
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! webextension-polyfill */ "../../../node_modules/webextension-polyfill/dist/browser-polyfill.js");
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(webextension_polyfill__WEBPACK_IMPORTED_MODULE_0__);
// Copyright 2026 testMate
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//   http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
// Messages passed between the background, the content scripts and the UI.
/**
 * A message from a content script to the background. The recorder's messages
 * are told apart by which flag is set, so every field is optional.
 *//** A message from the background to a content script. *//** Options for starting a recording. *//** A request from the studio UI to the background. *//** The recording state reported by `status`. *//** The recording reported by `steps`. *//** A notification from the background to the studio UI. *//**
 * Handles a runtime message. Returns true to answer later with
 * sendResponse, a promise to answer with its value, or nothing.
 *//**
 * Adds a runtime message listener. The polyfill's types describe each way of
 * answering as a separate listener type; ours may use any of them.
 */function addMessageListener(handler){webextension_polyfill__WEBPACK_IMPORTED_MODULE_0___default().runtime.onMessage.addListener(handler);}/** Reads a message as the given type when it is an object, otherwise null. */function asMessage(message){return message&&typeof message==='object'?message:null;}

/***/ },

/***/ "./common/ui-window.ts"
/*!*****************************!*\
  !*** ./common/ui-window.ts ***!
  \*****************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   MIN_UI_VIEWPORT_HEIGHT: () => (/* binding */ MIN_UI_VIEWPORT_HEIGHT),
/* harmony export */   MIN_UI_VIEWPORT_WIDTH: () => (/* binding */ MIN_UI_VIEWPORT_WIDTH),
/* harmony export */   UI_WINDOW_HEIGHT: () => (/* binding */ UI_WINDOW_HEIGHT),
/* harmony export */   UI_WINDOW_SIZE_KEY: () => (/* binding */ UI_WINDOW_SIZE_KEY),
/* harmony export */   UI_WINDOW_WIDTH: () => (/* binding */ UI_WINDOW_WIDTH),
/* harmony export */   minimumWindowSize: () => (/* binding */ minimumWindowSize),
/* harmony export */   windowSizeToOpen: () => (/* binding */ windowSizeToOpen)
/* harmony export */ });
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
// Size the background asks for when it opens the studio window for the
// first time; afterwards it reuses the last size the page saved
const UI_WINDOW_WIDTH=560;const UI_WINDOW_HEIGHT=640;// storage.local key for the last good window size, in windows-API units
const UI_WINDOW_SIZE_KEY='tms:uiWindowSize';const MIN_SAVED_SIZE=200;const MAX_SAVED_SIZE=10000;/** A width and height pair. *//**
 * Picks the size to open the studio window at: the saved size if it is
 * plausible, otherwise the default.
 *
 * @param saved the value stored under UI_WINDOW_SIZE_KEY, if any
 */function windowSizeToOpen(saved){const isPlausible=value=>typeof value==='number'&&Number.isFinite(value)&&value>=MIN_SAVED_SIZE&&value<=MAX_SAVED_SIZE;if(saved&&isPlausible(saved.width)&&isPlausible(saved.height)){return{width:Math.round(saved.width),height:Math.round(saved.height)};}return{width:UI_WINDOW_WIDTH,height:UI_WINDOW_HEIGHT};}// Minimum visible page size (viewport) in CSS pixels, enforced by the page.
// The viewport is what matters: browsers reserve different, sometimes
// large, amounts of the window for frames and (hidden) toolbars.
const MIN_UI_VIEWPORT_WIDTH=540;const MIN_UI_VIEWPORT_HEIGHT=600;/**
 * Computes the window size, in windows-API units, needed for the page's
 * viewport to reach the minimum size. The window grows by exactly the
 * missing amount, converted from CSS pixels to windows-API units using the
 * measured ratio (Chrome uses CSS pixels; Firefox can use device pixels).
 *
 * @param apiSize size reported by
 * browser.windows for the window
 * @param outerSize the window's outer size
 * in CSS pixels (window.outerWidth / outerHeight)
 * @param viewportSize the page's viewport
 * in CSS pixels (window.innerWidth / innerHeight)
 * @returns the size to request, or
 * null when the viewport is already big enough
 */function minimumWindowSize(apiSize,outerSize,viewportSize){const sizes=[apiSize,outerSize,viewportSize];if(sizes.some(size=>!size.width||!size.height))return null;const apiWidth=apiSize.width;const apiHeight=apiSize.height;const missingWidth=Math.max(0,MIN_UI_VIEWPORT_WIDTH-viewportSize.width);const missingHeight=Math.max(0,MIN_UI_VIEWPORT_HEIGHT-viewportSize.height);if(!missingWidth&&!missingHeight)return null;const scaleX=apiWidth/outerSize.width;const scaleY=apiHeight/outerSize.height;return{width:Math.ceil(apiWidth+missingWidth*scaleX),height:Math.ceil(apiHeight+missingHeight*scaleY)};}

/***/ },

/***/ "../../../node_modules/base64-arraybuffer/lib/base64-arraybuffer.js"
/*!**************************************************************************!*\
  !*** ../../../node_modules/base64-arraybuffer/lib/base64-arraybuffer.js ***!
  \**************************************************************************/
(__unused_webpack_module, exports) {

/*
 * base64-arraybuffer
 * https://github.com/niklasvh/base64-arraybuffer
 *
 * Copyright (c) 2012 Niklas von Hertzen
 * Licensed under the MIT license.
 */
(function(chars){
  "use strict";

  exports.encode = function(arraybuffer) {
    var bytes = new Uint8Array(arraybuffer),
    i, len = bytes.length, base64 = "";

    for (i = 0; i < len; i+=3) {
      base64 += chars[bytes[i] >> 2];
      base64 += chars[((bytes[i] & 3) << 4) | (bytes[i + 1] >> 4)];
      base64 += chars[((bytes[i + 1] & 15) << 2) | (bytes[i + 2] >> 6)];
      base64 += chars[bytes[i + 2] & 63];
    }

    if ((len % 3) === 2) {
      base64 = base64.substring(0, base64.length - 1) + "=";
    } else if (len % 3 === 1) {
      base64 = base64.substring(0, base64.length - 2) + "==";
    }

    return base64;
  };

  exports.decode =  function(base64) {
    var bufferLength = base64.length * 0.75,
    len = base64.length, i, p = 0,
    encoded1, encoded2, encoded3, encoded4;

    if (base64[base64.length - 1] === "=") {
      bufferLength--;
      if (base64[base64.length - 2] === "=") {
        bufferLength--;
      }
    }

    var arraybuffer = new ArrayBuffer(bufferLength),
    bytes = new Uint8Array(arraybuffer);

    for (i = 0; i < len; i+=4) {
      encoded1 = chars.indexOf(base64[i]);
      encoded2 = chars.indexOf(base64[i+1]);
      encoded3 = chars.indexOf(base64[i+2]);
      encoded4 = chars.indexOf(base64[i+3]);

      bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
      bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
      bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
    }

    return arraybuffer;
  };
})("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/");


/***/ },

/***/ "../../../node_modules/blob/index.js"
/*!*******************************************!*\
  !*** ../../../node_modules/blob/index.js ***!
  \*******************************************/
(module) {

/**
 * Create a blob builder even when vendor prefixes exist
 */

var BlobBuilder = typeof BlobBuilder !== 'undefined' ? BlobBuilder :
  typeof WebKitBlobBuilder !== 'undefined' ? WebKitBlobBuilder :
  typeof MSBlobBuilder !== 'undefined' ? MSBlobBuilder :
  typeof MozBlobBuilder !== 'undefined' ? MozBlobBuilder : 
  false;

/**
 * Check if Blob constructor is supported
 */

var blobSupported = (function() {
  try {
    var a = new Blob(['hi']);
    return a.size === 2;
  } catch(e) {
    return false;
  }
})();

/**
 * Check if Blob constructor supports ArrayBufferViews
 * Fails in Safari 6, so we need to map to ArrayBuffers there.
 */

var blobSupportsArrayBufferView = blobSupported && (function() {
  try {
    var b = new Blob([new Uint8Array([1,2])]);
    return b.size === 2;
  } catch(e) {
    return false;
  }
})();

/**
 * Check if BlobBuilder is supported
 */

var blobBuilderSupported = BlobBuilder
  && BlobBuilder.prototype.append
  && BlobBuilder.prototype.getBlob;

/**
 * Helper function that maps ArrayBufferViews to ArrayBuffers
 * Used by BlobBuilder constructor and old browsers that didn't
 * support it in the Blob constructor.
 */

function mapArrayBufferViews(ary) {
  return ary.map(function(chunk) {
    if (chunk.buffer instanceof ArrayBuffer) {
      var buf = chunk.buffer;

      // if this is a subarray, make a copy so we only
      // include the subarray region from the underlying buffer
      if (chunk.byteLength !== buf.byteLength) {
        var copy = new Uint8Array(chunk.byteLength);
        copy.set(new Uint8Array(buf, chunk.byteOffset, chunk.byteLength));
        buf = copy.buffer;
      }

      return buf;
    }

    return chunk;
  });
}

function BlobBuilderConstructor(ary, options) {
  options = options || {};

  var bb = new BlobBuilder();
  mapArrayBufferViews(ary).forEach(function(part) {
    bb.append(part);
  });

  return (options.type) ? bb.getBlob(options.type) : bb.getBlob();
};

function BlobConstructor(ary, options) {
  return new Blob(mapArrayBufferViews(ary), options || {});
};

if (typeof Blob !== 'undefined') {
  BlobBuilderConstructor.prototype = Blob.prototype;
  BlobConstructor.prototype = Blob.prototype;
}

module.exports = (function() {
  if (blobSupported) {
    return blobSupportsArrayBufferView ? Blob : BlobConstructor;
  } else if (blobBuilderSupported) {
    return BlobBuilderConstructor;
  } else {
    return undefined;
  }
})();


/***/ },

/***/ "../../../node_modules/component-emitter/index.js"
/*!********************************************************!*\
  !*** ../../../node_modules/component-emitter/index.js ***!
  \********************************************************/
(module) {


/**
 * Expose `Emitter`.
 */

if (true) {
  module.exports = Emitter;
}

/**
 * Initialize a new `Emitter`.
 *
 * @api public
 */

function Emitter(obj) {
  if (obj) return mixin(obj);
};

/**
 * Mixin the emitter properties.
 *
 * @param {Object} obj
 * @return {Object}
 * @api private
 */

function mixin(obj) {
  for (var key in Emitter.prototype) {
    obj[key] = Emitter.prototype[key];
  }
  return obj;
}

/**
 * Listen on the given `event` with `fn`.
 *
 * @param {String} event
 * @param {Function} fn
 * @return {Emitter}
 * @api public
 */

Emitter.prototype.on =
Emitter.prototype.addEventListener = function(event, fn){
  this._callbacks = this._callbacks || {};
  (this._callbacks['$' + event] = this._callbacks['$' + event] || [])
    .push(fn);
  return this;
};

/**
 * Adds an `event` listener that will be invoked a single
 * time then automatically removed.
 *
 * @param {String} event
 * @param {Function} fn
 * @return {Emitter}
 * @api public
 */

Emitter.prototype.once = function(event, fn){
  function on() {
    this.off(event, on);
    fn.apply(this, arguments);
  }

  on.fn = fn;
  this.on(event, on);
  return this;
};

/**
 * Remove the given callback for `event` or all
 * registered callbacks.
 *
 * @param {String} event
 * @param {Function} fn
 * @return {Emitter}
 * @api public
 */

Emitter.prototype.off =
Emitter.prototype.removeListener =
Emitter.prototype.removeAllListeners =
Emitter.prototype.removeEventListener = function(event, fn){
  this._callbacks = this._callbacks || {};

  // all
  if (0 == arguments.length) {
    this._callbacks = {};
    return this;
  }

  // specific event
  var callbacks = this._callbacks['$' + event];
  if (!callbacks) return this;

  // remove all handlers
  if (1 == arguments.length) {
    delete this._callbacks['$' + event];
    return this;
  }

  // remove specific handler
  var cb;
  for (var i = 0; i < callbacks.length; i++) {
    cb = callbacks[i];
    if (cb === fn || cb.fn === fn) {
      callbacks.splice(i, 1);
      break;
    }
  }

  // Remove event specific arrays for event types that no
  // one is subscribed for to avoid memory leak.
  if (callbacks.length === 0) {
    delete this._callbacks['$' + event];
  }

  return this;
};

/**
 * Emit `event` with the given args.
 *
 * @param {String} event
 * @param {Mixed} ...
 * @return {Emitter}
 */

Emitter.prototype.emit = function(event){
  this._callbacks = this._callbacks || {};

  var args = new Array(arguments.length - 1)
    , callbacks = this._callbacks['$' + event];

  for (var i = 1; i < arguments.length; i++) {
    args[i - 1] = arguments[i];
  }

  if (callbacks) {
    callbacks = callbacks.slice(0);
    for (var i = 0, len = callbacks.length; i < len; ++i) {
      callbacks[i].apply(this, args);
    }
  }

  return this;
};

/**
 * Return array of callbacks for `event`.
 *
 * @param {String} event
 * @return {Array}
 * @api public
 */

Emitter.prototype.listeners = function(event){
  this._callbacks = this._callbacks || {};
  return this._callbacks['$' + event] || [];
};

/**
 * Check if this emitter has `event` handlers.
 *
 * @param {String} event
 * @return {Boolean}
 * @api public
 */

Emitter.prototype.hasListeners = function(event){
  return !! this.listeners(event).length;
};


/***/ },

/***/ "../../../node_modules/component-inherit/index.js"
/*!********************************************************!*\
  !*** ../../../node_modules/component-inherit/index.js ***!
  \********************************************************/
(module) {


module.exports = function(a, b){
  var fn = function(){};
  fn.prototype = b.prototype;
  a.prototype = new fn;
  a.prototype.constructor = a;
};

/***/ },

/***/ "../../../node_modules/engine.io-client/lib/globalThis.browser.js"
/*!************************************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/globalThis.browser.js ***!
  \************************************************************************/
(module) {

module.exports = (function () {
  if (typeof self !== 'undefined') {
    return self;
  } else if (typeof window !== 'undefined') {
    return window;
  } else {
    return Function('return this')(); // eslint-disable-line no-new-func
  }
})();


/***/ },

/***/ "../../../node_modules/engine.io-client/lib/index.js"
/*!***********************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/index.js ***!
  \***********************************************************/
(module, __unused_webpack_exports, __webpack_require__) {


module.exports = __webpack_require__(/*! ./socket */ "../../../node_modules/engine.io-client/lib/socket.js");

/**
 * Exports parser
 *
 * @api public
 *
 */
module.exports.parser = __webpack_require__(/*! engine.io-parser */ "../../../node_modules/engine.io-parser/lib/browser.js");


/***/ },

/***/ "../../../node_modules/engine.io-client/lib/socket.js"
/*!************************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/socket.js ***!
  \************************************************************/
(module, __unused_webpack_exports, __webpack_require__) {

/**
 * Module dependencies.
 */

var transports = __webpack_require__(/*! ./transports/index */ "../../../node_modules/engine.io-client/lib/transports/index.js");
var Emitter = __webpack_require__(/*! component-emitter */ "../../../node_modules/component-emitter/index.js");
var debug = __webpack_require__(/*! debug */ "../../../node_modules/engine.io-client/node_modules/debug/src/browser.js")('engine.io-client:socket');
var index = __webpack_require__(/*! indexof */ "../../../node_modules/indexof/index.js");
var parser = __webpack_require__(/*! engine.io-parser */ "../../../node_modules/engine.io-parser/lib/browser.js");
var parseuri = __webpack_require__(/*! parseuri */ "../../../node_modules/parseuri/index.js");
var parseqs = __webpack_require__(/*! parseqs */ "../../../node_modules/parseqs/index.js");

/**
 * Module exports.
 */

module.exports = Socket;

/**
 * Socket constructor.
 *
 * @param {String|Object} uri or options
 * @param {Object} options
 * @api public
 */

function Socket (uri, opts) {
  if (!(this instanceof Socket)) return new Socket(uri, opts);

  opts = opts || {};

  if (uri && 'object' === typeof uri) {
    opts = uri;
    uri = null;
  }

  if (uri) {
    uri = parseuri(uri);
    opts.hostname = uri.host;
    opts.secure = uri.protocol === 'https' || uri.protocol === 'wss';
    opts.port = uri.port;
    if (uri.query) opts.query = uri.query;
  } else if (opts.host) {
    opts.hostname = parseuri(opts.host).host;
  }

  this.secure = null != opts.secure ? opts.secure
    : (typeof location !== 'undefined' && 'https:' === location.protocol);

  if (opts.hostname && !opts.port) {
    // if no port is specified manually, use the protocol default
    opts.port = this.secure ? '443' : '80';
  }

  this.agent = opts.agent || false;
  this.hostname = opts.hostname ||
    (typeof location !== 'undefined' ? location.hostname : 'localhost');
  this.port = opts.port || (typeof location !== 'undefined' && location.port
      ? location.port
      : (this.secure ? 443 : 80));
  this.query = opts.query || {};
  if ('string' === typeof this.query) this.query = parseqs.decode(this.query);
  this.upgrade = false !== opts.upgrade;
  this.path = (opts.path || '/engine.io').replace(/\/$/, '') + '/';
  this.forceJSONP = !!opts.forceJSONP;
  this.jsonp = false !== opts.jsonp;
  this.forceBase64 = !!opts.forceBase64;
  this.enablesXDR = !!opts.enablesXDR;
  this.withCredentials = false !== opts.withCredentials;
  this.timestampParam = opts.timestampParam || 't';
  this.timestampRequests = opts.timestampRequests;
  this.transports = opts.transports || ['polling', 'websocket'];
  this.transportOptions = opts.transportOptions || {};
  this.readyState = '';
  this.writeBuffer = [];
  this.prevBufferLen = 0;
  this.policyPort = opts.policyPort || 843;
  this.rememberUpgrade = opts.rememberUpgrade || false;
  this.binaryType = null;
  this.onlyBinaryUpgrades = opts.onlyBinaryUpgrades;
  this.perMessageDeflate = false !== opts.perMessageDeflate ? (opts.perMessageDeflate || {}) : false;

  if (true === this.perMessageDeflate) this.perMessageDeflate = {};
  if (this.perMessageDeflate && null == this.perMessageDeflate.threshold) {
    this.perMessageDeflate.threshold = 1024;
  }

  // SSL options for Node.js client
  this.pfx = opts.pfx || undefined;
  this.key = opts.key || undefined;
  this.passphrase = opts.passphrase || undefined;
  this.cert = opts.cert || undefined;
  this.ca = opts.ca || undefined;
  this.ciphers = opts.ciphers || undefined;
  this.rejectUnauthorized = opts.rejectUnauthorized === undefined ? true : opts.rejectUnauthorized;
  this.forceNode = !!opts.forceNode;

  // detect ReactNative environment
  this.isReactNative = (typeof navigator !== 'undefined' && typeof navigator.product === 'string' && navigator.product.toLowerCase() === 'reactnative');

  // other options for Node.js or ReactNative client
  if (typeof self === 'undefined' || this.isReactNative) {
    if (opts.extraHeaders && Object.keys(opts.extraHeaders).length > 0) {
      this.extraHeaders = opts.extraHeaders;
    }

    if (opts.localAddress) {
      this.localAddress = opts.localAddress;
    }
  }

  // set on handshake
  this.id = null;
  this.upgrades = null;
  this.pingInterval = null;
  this.pingTimeout = null;

  // set on heartbeat
  this.pingIntervalTimer = null;
  this.pingTimeoutTimer = null;

  this.open();
}

Socket.priorWebsocketSuccess = false;

/**
 * Mix in `Emitter`.
 */

Emitter(Socket.prototype);

/**
 * Protocol version.
 *
 * @api public
 */

Socket.protocol = parser.protocol; // this is an int

/**
 * Expose deps for legacy compatibility
 * and standalone browser access.
 */

Socket.Socket = Socket;
Socket.Transport = __webpack_require__(/*! ./transport */ "../../../node_modules/engine.io-client/lib/transport.js");
Socket.transports = __webpack_require__(/*! ./transports/index */ "../../../node_modules/engine.io-client/lib/transports/index.js");
Socket.parser = __webpack_require__(/*! engine.io-parser */ "../../../node_modules/engine.io-parser/lib/browser.js");

/**
 * Creates transport of the given type.
 *
 * @param {String} transport name
 * @return {Transport}
 * @api private
 */

Socket.prototype.createTransport = function (name) {
  debug('creating transport "%s"', name);
  var query = clone(this.query);

  // append engine.io protocol identifier
  query.EIO = parser.protocol;

  // transport name
  query.transport = name;

  // per-transport options
  var options = this.transportOptions[name] || {};

  // session id if we already have one
  if (this.id) query.sid = this.id;

  var transport = new transports[name]({
    query: query,
    socket: this,
    agent: options.agent || this.agent,
    hostname: options.hostname || this.hostname,
    port: options.port || this.port,
    secure: options.secure || this.secure,
    path: options.path || this.path,
    forceJSONP: options.forceJSONP || this.forceJSONP,
    jsonp: options.jsonp || this.jsonp,
    forceBase64: options.forceBase64 || this.forceBase64,
    enablesXDR: options.enablesXDR || this.enablesXDR,
    withCredentials: options.withCredentials || this.withCredentials,
    timestampRequests: options.timestampRequests || this.timestampRequests,
    timestampParam: options.timestampParam || this.timestampParam,
    policyPort: options.policyPort || this.policyPort,
    pfx: options.pfx || this.pfx,
    key: options.key || this.key,
    passphrase: options.passphrase || this.passphrase,
    cert: options.cert || this.cert,
    ca: options.ca || this.ca,
    ciphers: options.ciphers || this.ciphers,
    rejectUnauthorized: options.rejectUnauthorized || this.rejectUnauthorized,
    perMessageDeflate: options.perMessageDeflate || this.perMessageDeflate,
    extraHeaders: options.extraHeaders || this.extraHeaders,
    forceNode: options.forceNode || this.forceNode,
    localAddress: options.localAddress || this.localAddress,
    requestTimeout: options.requestTimeout || this.requestTimeout,
    protocols: options.protocols || void (0),
    isReactNative: this.isReactNative
  });

  return transport;
};

function clone (obj) {
  var o = {};
  for (var i in obj) {
    if (obj.hasOwnProperty(i)) {
      o[i] = obj[i];
    }
  }
  return o;
}

/**
 * Initializes transport to use and starts probe.
 *
 * @api private
 */
Socket.prototype.open = function () {
  var transport;
  if (this.rememberUpgrade && Socket.priorWebsocketSuccess && this.transports.indexOf('websocket') !== -1) {
    transport = 'websocket';
  } else if (0 === this.transports.length) {
    // Emit error on next tick so it can be listened to
    var self = this;
    setTimeout(function () {
      self.emit('error', 'No transports available');
    }, 0);
    return;
  } else {
    transport = this.transports[0];
  }
  this.readyState = 'opening';

  // Retry with the next transport if the transport is disabled (jsonp: false)
  try {
    transport = this.createTransport(transport);
  } catch (e) {
    this.transports.shift();
    this.open();
    return;
  }

  transport.open();
  this.setTransport(transport);
};

/**
 * Sets the current transport. Disables the existing one (if any).
 *
 * @api private
 */

Socket.prototype.setTransport = function (transport) {
  debug('setting transport %s', transport.name);
  var self = this;

  if (this.transport) {
    debug('clearing existing transport %s', this.transport.name);
    this.transport.removeAllListeners();
  }

  // set up transport
  this.transport = transport;

  // set up transport listeners
  transport
  .on('drain', function () {
    self.onDrain();
  })
  .on('packet', function (packet) {
    self.onPacket(packet);
  })
  .on('error', function (e) {
    self.onError(e);
  })
  .on('close', function () {
    self.onClose('transport close');
  });
};

/**
 * Probes a transport.
 *
 * @param {String} transport name
 * @api private
 */

Socket.prototype.probe = function (name) {
  debug('probing transport "%s"', name);
  var transport = this.createTransport(name, { probe: 1 });
  var failed = false;
  var self = this;

  Socket.priorWebsocketSuccess = false;

  function onTransportOpen () {
    if (self.onlyBinaryUpgrades) {
      var upgradeLosesBinary = !this.supportsBinary && self.transport.supportsBinary;
      failed = failed || upgradeLosesBinary;
    }
    if (failed) return;

    debug('probe transport "%s" opened', name);
    transport.send([{ type: 'ping', data: 'probe' }]);
    transport.once('packet', function (msg) {
      if (failed) return;
      if ('pong' === msg.type && 'probe' === msg.data) {
        debug('probe transport "%s" pong', name);
        self.upgrading = true;
        self.emit('upgrading', transport);
        if (!transport) return;
        Socket.priorWebsocketSuccess = 'websocket' === transport.name;

        debug('pausing current transport "%s"', self.transport.name);
        self.transport.pause(function () {
          if (failed) return;
          if ('closed' === self.readyState) return;
          debug('changing transport and sending upgrade packet');

          cleanup();

          self.setTransport(transport);
          transport.send([{ type: 'upgrade' }]);
          self.emit('upgrade', transport);
          transport = null;
          self.upgrading = false;
          self.flush();
        });
      } else {
        debug('probe transport "%s" failed', name);
        var err = new Error('probe error');
        err.transport = transport.name;
        self.emit('upgradeError', err);
      }
    });
  }

  function freezeTransport () {
    if (failed) return;

    // Any callback called by transport should be ignored since now
    failed = true;

    cleanup();

    transport.close();
    transport = null;
  }

  // Handle any error that happens while probing
  function onerror (err) {
    var error = new Error('probe error: ' + err);
    error.transport = transport.name;

    freezeTransport();

    debug('probe transport "%s" failed because of error: %s', name, err);

    self.emit('upgradeError', error);
  }

  function onTransportClose () {
    onerror('transport closed');
  }

  // When the socket is closed while we're probing
  function onclose () {
    onerror('socket closed');
  }

  // When the socket is upgraded while we're probing
  function onupgrade (to) {
    if (transport && to.name !== transport.name) {
      debug('"%s" works - aborting "%s"', to.name, transport.name);
      freezeTransport();
    }
  }

  // Remove all listeners on the transport and on self
  function cleanup () {
    transport.removeListener('open', onTransportOpen);
    transport.removeListener('error', onerror);
    transport.removeListener('close', onTransportClose);
    self.removeListener('close', onclose);
    self.removeListener('upgrading', onupgrade);
  }

  transport.once('open', onTransportOpen);
  transport.once('error', onerror);
  transport.once('close', onTransportClose);

  this.once('close', onclose);
  this.once('upgrading', onupgrade);

  transport.open();
};

/**
 * Called when connection is deemed open.
 *
 * @api public
 */

Socket.prototype.onOpen = function () {
  debug('socket open');
  this.readyState = 'open';
  Socket.priorWebsocketSuccess = 'websocket' === this.transport.name;
  this.emit('open');
  this.flush();

  // we check for `readyState` in case an `open`
  // listener already closed the socket
  if ('open' === this.readyState && this.upgrade && this.transport.pause) {
    debug('starting upgrade probes');
    for (var i = 0, l = this.upgrades.length; i < l; i++) {
      this.probe(this.upgrades[i]);
    }
  }
};

/**
 * Handles a packet.
 *
 * @api private
 */

Socket.prototype.onPacket = function (packet) {
  if ('opening' === this.readyState || 'open' === this.readyState ||
      'closing' === this.readyState) {
    debug('socket receive: type "%s", data "%s"', packet.type, packet.data);

    this.emit('packet', packet);

    // Socket is live - any packet counts
    this.emit('heartbeat');

    switch (packet.type) {
      case 'open':
        this.onHandshake(JSON.parse(packet.data));
        break;

      case 'pong':
        this.setPing();
        this.emit('pong');
        break;

      case 'error':
        var err = new Error('server error');
        err.code = packet.data;
        this.onError(err);
        break;

      case 'message':
        this.emit('data', packet.data);
        this.emit('message', packet.data);
        break;
    }
  } else {
    debug('packet received with socket readyState "%s"', this.readyState);
  }
};

/**
 * Called upon handshake completion.
 *
 * @param {Object} handshake obj
 * @api private
 */

Socket.prototype.onHandshake = function (data) {
  this.emit('handshake', data);
  this.id = data.sid;
  this.transport.query.sid = data.sid;
  this.upgrades = this.filterUpgrades(data.upgrades);
  this.pingInterval = data.pingInterval;
  this.pingTimeout = data.pingTimeout;
  this.onOpen();
  // In case open handler closes socket
  if ('closed' === this.readyState) return;
  this.setPing();

  // Prolong liveness of socket on heartbeat
  this.removeListener('heartbeat', this.onHeartbeat);
  this.on('heartbeat', this.onHeartbeat);
};

/**
 * Resets ping timeout.
 *
 * @api private
 */

Socket.prototype.onHeartbeat = function (timeout) {
  clearTimeout(this.pingTimeoutTimer);
  var self = this;
  self.pingTimeoutTimer = setTimeout(function () {
    if ('closed' === self.readyState) return;
    self.onClose('ping timeout');
  }, timeout || (self.pingInterval + self.pingTimeout));
};

/**
 * Pings server every `this.pingInterval` and expects response
 * within `this.pingTimeout` or closes connection.
 *
 * @api private
 */

Socket.prototype.setPing = function () {
  var self = this;
  clearTimeout(self.pingIntervalTimer);
  self.pingIntervalTimer = setTimeout(function () {
    debug('writing ping packet - expecting pong within %sms', self.pingTimeout);
    self.ping();
    self.onHeartbeat(self.pingTimeout);
  }, self.pingInterval);
};

/**
* Sends a ping packet.
*
* @api private
*/

Socket.prototype.ping = function () {
  var self = this;
  this.sendPacket('ping', function () {
    self.emit('ping');
  });
};

/**
 * Called on `drain` event
 *
 * @api private
 */

Socket.prototype.onDrain = function () {
  this.writeBuffer.splice(0, this.prevBufferLen);

  // setting prevBufferLen = 0 is very important
  // for example, when upgrading, upgrade packet is sent over,
  // and a nonzero prevBufferLen could cause problems on `drain`
  this.prevBufferLen = 0;

  if (0 === this.writeBuffer.length) {
    this.emit('drain');
  } else {
    this.flush();
  }
};

/**
 * Flush write buffers.
 *
 * @api private
 */

Socket.prototype.flush = function () {
  if ('closed' !== this.readyState && this.transport.writable &&
    !this.upgrading && this.writeBuffer.length) {
    debug('flushing %d packets in socket', this.writeBuffer.length);
    this.transport.send(this.writeBuffer);
    // keep track of current length of writeBuffer
    // splice writeBuffer and callbackBuffer on `drain`
    this.prevBufferLen = this.writeBuffer.length;
    this.emit('flush');
  }
};

/**
 * Sends a message.
 *
 * @param {String} message.
 * @param {Function} callback function.
 * @param {Object} options.
 * @return {Socket} for chaining.
 * @api public
 */

Socket.prototype.write =
Socket.prototype.send = function (msg, options, fn) {
  this.sendPacket('message', msg, options, fn);
  return this;
};

/**
 * Sends a packet.
 *
 * @param {String} packet type.
 * @param {String} data.
 * @param {Object} options.
 * @param {Function} callback function.
 * @api private
 */

Socket.prototype.sendPacket = function (type, data, options, fn) {
  if ('function' === typeof data) {
    fn = data;
    data = undefined;
  }

  if ('function' === typeof options) {
    fn = options;
    options = null;
  }

  if ('closing' === this.readyState || 'closed' === this.readyState) {
    return;
  }

  options = options || {};
  options.compress = false !== options.compress;

  var packet = {
    type: type,
    data: data,
    options: options
  };
  this.emit('packetCreate', packet);
  this.writeBuffer.push(packet);
  if (fn) this.once('flush', fn);
  this.flush();
};

/**
 * Closes the connection.
 *
 * @api private
 */

Socket.prototype.close = function () {
  if ('opening' === this.readyState || 'open' === this.readyState) {
    this.readyState = 'closing';

    var self = this;

    if (this.writeBuffer.length) {
      this.once('drain', function () {
        if (this.upgrading) {
          waitForUpgrade();
        } else {
          close();
        }
      });
    } else if (this.upgrading) {
      waitForUpgrade();
    } else {
      close();
    }
  }

  function close () {
    self.onClose('forced close');
    debug('socket closing - telling transport to close');
    self.transport.close();
  }

  function cleanupAndClose () {
    self.removeListener('upgrade', cleanupAndClose);
    self.removeListener('upgradeError', cleanupAndClose);
    close();
  }

  function waitForUpgrade () {
    // wait for upgrade to finish since we can't send packets while pausing a transport
    self.once('upgrade', cleanupAndClose);
    self.once('upgradeError', cleanupAndClose);
  }

  return this;
};

/**
 * Called upon transport error
 *
 * @api private
 */

Socket.prototype.onError = function (err) {
  debug('socket error %j', err);
  Socket.priorWebsocketSuccess = false;
  this.emit('error', err);
  this.onClose('transport error', err);
};

/**
 * Called upon transport close.
 *
 * @api private
 */

Socket.prototype.onClose = function (reason, desc) {
  if ('opening' === this.readyState || 'open' === this.readyState || 'closing' === this.readyState) {
    debug('socket close with reason: "%s"', reason);
    var self = this;

    // clear timers
    clearTimeout(this.pingIntervalTimer);
    clearTimeout(this.pingTimeoutTimer);

    // stop event from firing again for transport
    this.transport.removeAllListeners('close');

    // ensure transport won't stay open
    this.transport.close();

    // ignore further transport communication
    this.transport.removeAllListeners();

    // set ready state
    this.readyState = 'closed';

    // clear session id
    this.id = null;

    // emit close event
    this.emit('close', reason, desc);

    // clean buffers after, so users can still
    // grab the buffers on `close` event
    self.writeBuffer = [];
    self.prevBufferLen = 0;
  }
};

/**
 * Filters upgrades, returning only those matching client transports.
 *
 * @param {Array} server upgrades
 * @api private
 *
 */

Socket.prototype.filterUpgrades = function (upgrades) {
  var filteredUpgrades = [];
  for (var i = 0, j = upgrades.length; i < j; i++) {
    if (~index(this.transports, upgrades[i])) filteredUpgrades.push(upgrades[i]);
  }
  return filteredUpgrades;
};


/***/ },

/***/ "../../../node_modules/engine.io-client/lib/transport.js"
/*!***************************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/transport.js ***!
  \***************************************************************/
(module, __unused_webpack_exports, __webpack_require__) {

/**
 * Module dependencies.
 */

var parser = __webpack_require__(/*! engine.io-parser */ "../../../node_modules/engine.io-parser/lib/browser.js");
var Emitter = __webpack_require__(/*! component-emitter */ "../../../node_modules/component-emitter/index.js");

/**
 * Module exports.
 */

module.exports = Transport;

/**
 * Transport abstract constructor.
 *
 * @param {Object} options.
 * @api private
 */

function Transport (opts) {
  this.path = opts.path;
  this.hostname = opts.hostname;
  this.port = opts.port;
  this.secure = opts.secure;
  this.query = opts.query;
  this.timestampParam = opts.timestampParam;
  this.timestampRequests = opts.timestampRequests;
  this.readyState = '';
  this.agent = opts.agent || false;
  this.socket = opts.socket;
  this.enablesXDR = opts.enablesXDR;
  this.withCredentials = opts.withCredentials;

  // SSL options for Node.js client
  this.pfx = opts.pfx;
  this.key = opts.key;
  this.passphrase = opts.passphrase;
  this.cert = opts.cert;
  this.ca = opts.ca;
  this.ciphers = opts.ciphers;
  this.rejectUnauthorized = opts.rejectUnauthorized;
  this.forceNode = opts.forceNode;

  // results of ReactNative environment detection
  this.isReactNative = opts.isReactNative;

  // other options for Node.js client
  this.extraHeaders = opts.extraHeaders;
  this.localAddress = opts.localAddress;
}

/**
 * Mix in `Emitter`.
 */

Emitter(Transport.prototype);

/**
 * Emits an error.
 *
 * @param {String} str
 * @return {Transport} for chaining
 * @api public
 */

Transport.prototype.onError = function (msg, desc) {
  var err = new Error(msg);
  err.type = 'TransportError';
  err.description = desc;
  this.emit('error', err);
  return this;
};

/**
 * Opens the transport.
 *
 * @api public
 */

Transport.prototype.open = function () {
  if ('closed' === this.readyState || '' === this.readyState) {
    this.readyState = 'opening';
    this.doOpen();
  }

  return this;
};

/**
 * Closes the transport.
 *
 * @api private
 */

Transport.prototype.close = function () {
  if ('opening' === this.readyState || 'open' === this.readyState) {
    this.doClose();
    this.onClose();
  }

  return this;
};

/**
 * Sends multiple packets.
 *
 * @param {Array} packets
 * @api private
 */

Transport.prototype.send = function (packets) {
  if ('open' === this.readyState) {
    this.write(packets);
  } else {
    throw new Error('Transport not open');
  }
};

/**
 * Called upon open
 *
 * @api private
 */

Transport.prototype.onOpen = function () {
  this.readyState = 'open';
  this.writable = true;
  this.emit('open');
};

/**
 * Called with data.
 *
 * @param {String} data
 * @api private
 */

Transport.prototype.onData = function (data) {
  var packet = parser.decodePacket(data, this.socket.binaryType);
  this.onPacket(packet);
};

/**
 * Called with a decoded packet.
 */

Transport.prototype.onPacket = function (packet) {
  this.emit('packet', packet);
};

/**
 * Called upon close.
 *
 * @api private
 */

Transport.prototype.onClose = function () {
  this.readyState = 'closed';
  this.emit('close');
};


/***/ },

/***/ "../../../node_modules/engine.io-client/lib/transports/index.js"
/*!**********************************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/transports/index.js ***!
  \**********************************************************************/
(__unused_webpack_module, exports, __webpack_require__) {

/**
 * Module dependencies
 */

var XMLHttpRequest = __webpack_require__(/*! ./xmlhttprequest */ "../../../node_modules/engine.io-client/lib/transports/xmlhttprequest.browser.js");
var XHR = __webpack_require__(/*! ./polling-xhr */ "../../../node_modules/engine.io-client/lib/transports/polling-xhr.js");
var JSONP = __webpack_require__(/*! ./polling-jsonp */ "../../../node_modules/engine.io-client/lib/transports/polling-jsonp.js");
var websocket = __webpack_require__(/*! ./websocket */ "../../../node_modules/engine.io-client/lib/transports/websocket.js");

/**
 * Export transports.
 */

exports.polling = polling;
exports.websocket = websocket;

/**
 * Polling transport polymorphic constructor.
 * Decides on xhr vs jsonp based on feature detection.
 *
 * @api private
 */

function polling (opts) {
  var xhr;
  var xd = false;
  var xs = false;
  var jsonp = false !== opts.jsonp;

  if (typeof location !== 'undefined') {
    var isSSL = 'https:' === location.protocol;
    var port = location.port;

    // some user agents have empty `location.port`
    if (!port) {
      port = isSSL ? 443 : 80;
    }

    xd = opts.hostname !== location.hostname || port !== opts.port;
    xs = opts.secure !== isSSL;
  }

  opts.xdomain = xd;
  opts.xscheme = xs;
  xhr = new XMLHttpRequest(opts);

  if ('open' in xhr && !opts.forceJSONP) {
    return new XHR(opts);
  } else {
    if (!jsonp) throw new Error('JSONP disabled');
    return new JSONP(opts);
  }
}


/***/ },

/***/ "../../../node_modules/engine.io-client/lib/transports/polling-jsonp.js"
/*!******************************************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/transports/polling-jsonp.js ***!
  \******************************************************************************/
(module, __unused_webpack_exports, __webpack_require__) {

/**
 * Module requirements.
 */

var Polling = __webpack_require__(/*! ./polling */ "../../../node_modules/engine.io-client/lib/transports/polling.js");
var inherit = __webpack_require__(/*! component-inherit */ "../../../node_modules/component-inherit/index.js");
var globalThis = __webpack_require__(/*! ../globalThis */ "../../../node_modules/engine.io-client/lib/globalThis.browser.js");

/**
 * Module exports.
 */

module.exports = JSONPPolling;

/**
 * Cached regular expressions.
 */

var rNewline = /\n/g;
var rEscapedNewline = /\\n/g;

/**
 * Global JSONP callbacks.
 */

var callbacks;

/**
 * Noop.
 */

function empty () { }

/**
 * JSONP Polling constructor.
 *
 * @param {Object} opts.
 * @api public
 */

function JSONPPolling (opts) {
  Polling.call(this, opts);

  this.query = this.query || {};

  // define global callbacks array if not present
  // we do this here (lazily) to avoid unneeded global pollution
  if (!callbacks) {
    // we need to consider multiple engines in the same page
    callbacks = globalThis.___eio = (globalThis.___eio || []);
  }

  // callback identifier
  this.index = callbacks.length;

  // add callback to jsonp global
  var self = this;
  callbacks.push(function (msg) {
    self.onData(msg);
  });

  // append to query string
  this.query.j = this.index;

  // prevent spurious errors from being emitted when the window is unloaded
  if (typeof addEventListener === 'function') {
    addEventListener('beforeunload', function () {
      if (self.script) self.script.onerror = empty;
    }, false);
  }
}

/**
 * Inherits from Polling.
 */

inherit(JSONPPolling, Polling);

/*
 * JSONP only supports binary as base64 encoded strings
 */

JSONPPolling.prototype.supportsBinary = false;

/**
 * Closes the socket.
 *
 * @api private
 */

JSONPPolling.prototype.doClose = function () {
  if (this.script) {
    this.script.parentNode.removeChild(this.script);
    this.script = null;
  }

  if (this.form) {
    this.form.parentNode.removeChild(this.form);
    this.form = null;
    this.iframe = null;
  }

  Polling.prototype.doClose.call(this);
};

/**
 * Starts a poll cycle.
 *
 * @api private
 */

JSONPPolling.prototype.doPoll = function () {
  var self = this;
  var script = document.createElement('script');

  if (this.script) {
    this.script.parentNode.removeChild(this.script);
    this.script = null;
  }

  script.async = true;
  script.src = this.uri();
  script.onerror = function (e) {
    self.onError('jsonp poll error', e);
  };

  var insertAt = document.getElementsByTagName('script')[0];
  if (insertAt) {
    insertAt.parentNode.insertBefore(script, insertAt);
  } else {
    (document.head || document.body).appendChild(script);
  }
  this.script = script;

  var isUAgecko = 'undefined' !== typeof navigator && /gecko/i.test(navigator.userAgent);

  if (isUAgecko) {
    setTimeout(function () {
      var iframe = document.createElement('iframe');
      document.body.appendChild(iframe);
      document.body.removeChild(iframe);
    }, 100);
  }
};

/**
 * Writes with a hidden iframe.
 *
 * @param {String} data to send
 * @param {Function} called upon flush.
 * @api private
 */

JSONPPolling.prototype.doWrite = function (data, fn) {
  var self = this;

  if (!this.form) {
    var form = document.createElement('form');
    var area = document.createElement('textarea');
    var id = this.iframeId = 'eio_iframe_' + this.index;
    var iframe;

    form.className = 'socketio';
    form.style.position = 'absolute';
    form.style.top = '-1000px';
    form.style.left = '-1000px';
    form.target = id;
    form.method = 'POST';
    form.setAttribute('accept-charset', 'utf-8');
    area.name = 'd';
    form.appendChild(area);
    document.body.appendChild(form);

    this.form = form;
    this.area = area;
  }

  this.form.action = this.uri();

  function complete () {
    initIframe();
    fn();
  }

  function initIframe () {
    if (self.iframe) {
      try {
        self.form.removeChild(self.iframe);
      } catch (e) {
        self.onError('jsonp polling iframe removal error', e);
      }
    }

    try {
      // ie6 dynamic iframes with target="" support (thanks Chris Lambacher)
      var html = '<iframe src="javascript:0" name="' + self.iframeId + '">';
      iframe = document.createElement(html);
    } catch (e) {
      iframe = document.createElement('iframe');
      iframe.name = self.iframeId;
      iframe.src = 'javascript:0';
    }

    iframe.id = self.iframeId;

    self.form.appendChild(iframe);
    self.iframe = iframe;
  }

  initIframe();

  // escape \n to prevent it from being converted into \r\n by some UAs
  // double escaping is required for escaped new lines because unescaping of new lines can be done safely on server-side
  data = data.replace(rEscapedNewline, '\\\n');
  this.area.value = data.replace(rNewline, '\\n');

  try {
    this.form.submit();
  } catch (e) {}

  if (this.iframe.attachEvent) {
    this.iframe.onreadystatechange = function () {
      if (self.iframe.readyState === 'complete') {
        complete();
      }
    };
  } else {
    this.iframe.onload = complete;
  }
};


/***/ },

/***/ "../../../node_modules/engine.io-client/lib/transports/polling-xhr.js"
/*!****************************************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/transports/polling-xhr.js ***!
  \****************************************************************************/
(module, __unused_webpack_exports, __webpack_require__) {

/* global attachEvent */

/**
 * Module requirements.
 */

var XMLHttpRequest = __webpack_require__(/*! ./xmlhttprequest */ "../../../node_modules/engine.io-client/lib/transports/xmlhttprequest.browser.js");
var Polling = __webpack_require__(/*! ./polling */ "../../../node_modules/engine.io-client/lib/transports/polling.js");
var Emitter = __webpack_require__(/*! component-emitter */ "../../../node_modules/component-emitter/index.js");
var inherit = __webpack_require__(/*! component-inherit */ "../../../node_modules/component-inherit/index.js");
var debug = __webpack_require__(/*! debug */ "../../../node_modules/engine.io-client/node_modules/debug/src/browser.js")('engine.io-client:polling-xhr');
var globalThis = __webpack_require__(/*! ../globalThis */ "../../../node_modules/engine.io-client/lib/globalThis.browser.js");

/**
 * Module exports.
 */

module.exports = XHR;
module.exports.Request = Request;

/**
 * Empty function
 */

function empty () {}

/**
 * XHR Polling constructor.
 *
 * @param {Object} opts
 * @api public
 */

function XHR (opts) {
  Polling.call(this, opts);
  this.requestTimeout = opts.requestTimeout;
  this.extraHeaders = opts.extraHeaders;

  if (typeof location !== 'undefined') {
    var isSSL = 'https:' === location.protocol;
    var port = location.port;

    // some user agents have empty `location.port`
    if (!port) {
      port = isSSL ? 443 : 80;
    }

    this.xd = (typeof location !== 'undefined' && opts.hostname !== location.hostname) ||
      port !== opts.port;
    this.xs = opts.secure !== isSSL;
  }
}

/**
 * Inherits from Polling.
 */

inherit(XHR, Polling);

/**
 * XHR supports binary
 */

XHR.prototype.supportsBinary = true;

/**
 * Creates a request.
 *
 * @param {String} method
 * @api private
 */

XHR.prototype.request = function (opts) {
  opts = opts || {};
  opts.uri = this.uri();
  opts.xd = this.xd;
  opts.xs = this.xs;
  opts.agent = this.agent || false;
  opts.supportsBinary = this.supportsBinary;
  opts.enablesXDR = this.enablesXDR;
  opts.withCredentials = this.withCredentials;

  // SSL options for Node.js client
  opts.pfx = this.pfx;
  opts.key = this.key;
  opts.passphrase = this.passphrase;
  opts.cert = this.cert;
  opts.ca = this.ca;
  opts.ciphers = this.ciphers;
  opts.rejectUnauthorized = this.rejectUnauthorized;
  opts.requestTimeout = this.requestTimeout;

  // other options for Node.js client
  opts.extraHeaders = this.extraHeaders;

  return new Request(opts);
};

/**
 * Sends data.
 *
 * @param {String} data to send.
 * @param {Function} called upon flush.
 * @api private
 */

XHR.prototype.doWrite = function (data, fn) {
  var isBinary = typeof data !== 'string' && data !== undefined;
  var req = this.request({ method: 'POST', data: data, isBinary: isBinary });
  var self = this;
  req.on('success', fn);
  req.on('error', function (err) {
    self.onError('xhr post error', err);
  });
  this.sendXhr = req;
};

/**
 * Starts a poll cycle.
 *
 * @api private
 */

XHR.prototype.doPoll = function () {
  debug('xhr poll');
  var req = this.request();
  var self = this;
  req.on('data', function (data) {
    self.onData(data);
  });
  req.on('error', function (err) {
    self.onError('xhr poll error', err);
  });
  this.pollXhr = req;
};

/**
 * Request constructor
 *
 * @param {Object} options
 * @api public
 */

function Request (opts) {
  this.method = opts.method || 'GET';
  this.uri = opts.uri;
  this.xd = !!opts.xd;
  this.xs = !!opts.xs;
  this.async = false !== opts.async;
  this.data = undefined !== opts.data ? opts.data : null;
  this.agent = opts.agent;
  this.isBinary = opts.isBinary;
  this.supportsBinary = opts.supportsBinary;
  this.enablesXDR = opts.enablesXDR;
  this.withCredentials = opts.withCredentials;
  this.requestTimeout = opts.requestTimeout;

  // SSL options for Node.js client
  this.pfx = opts.pfx;
  this.key = opts.key;
  this.passphrase = opts.passphrase;
  this.cert = opts.cert;
  this.ca = opts.ca;
  this.ciphers = opts.ciphers;
  this.rejectUnauthorized = opts.rejectUnauthorized;

  // other options for Node.js client
  this.extraHeaders = opts.extraHeaders;

  this.create();
}

/**
 * Mix in `Emitter`.
 */

Emitter(Request.prototype);

/**
 * Creates the XHR object and sends the request.
 *
 * @api private
 */

Request.prototype.create = function () {
  var opts = { agent: this.agent, xdomain: this.xd, xscheme: this.xs, enablesXDR: this.enablesXDR };

  // SSL options for Node.js client
  opts.pfx = this.pfx;
  opts.key = this.key;
  opts.passphrase = this.passphrase;
  opts.cert = this.cert;
  opts.ca = this.ca;
  opts.ciphers = this.ciphers;
  opts.rejectUnauthorized = this.rejectUnauthorized;

  var xhr = this.xhr = new XMLHttpRequest(opts);
  var self = this;

  try {
    debug('xhr open %s: %s', this.method, this.uri);
    xhr.open(this.method, this.uri, this.async);
    try {
      if (this.extraHeaders) {
        xhr.setDisableHeaderCheck && xhr.setDisableHeaderCheck(true);
        for (var i in this.extraHeaders) {
          if (this.extraHeaders.hasOwnProperty(i)) {
            xhr.setRequestHeader(i, this.extraHeaders[i]);
          }
        }
      }
    } catch (e) {}

    if ('POST' === this.method) {
      try {
        if (this.isBinary) {
          xhr.setRequestHeader('Content-type', 'application/octet-stream');
        } else {
          xhr.setRequestHeader('Content-type', 'text/plain;charset=UTF-8');
        }
      } catch (e) {}
    }

    try {
      xhr.setRequestHeader('Accept', '*/*');
    } catch (e) {}

    // ie6 check
    if ('withCredentials' in xhr) {
      xhr.withCredentials = this.withCredentials;
    }

    if (this.requestTimeout) {
      xhr.timeout = this.requestTimeout;
    }

    if (this.hasXDR()) {
      xhr.onload = function () {
        self.onLoad();
      };
      xhr.onerror = function () {
        self.onError(xhr.responseText);
      };
    } else {
      xhr.onreadystatechange = function () {
        if (xhr.readyState === 2) {
          try {
            var contentType = xhr.getResponseHeader('Content-Type');
            if (self.supportsBinary && contentType === 'application/octet-stream' || contentType === 'application/octet-stream; charset=UTF-8') {
              xhr.responseType = 'arraybuffer';
            }
          } catch (e) {}
        }
        if (4 !== xhr.readyState) return;
        if (200 === xhr.status || 1223 === xhr.status) {
          self.onLoad();
        } else {
          // make sure the `error` event handler that's user-set
          // does not throw in the same tick and gets caught here
          setTimeout(function () {
            self.onError(typeof xhr.status === 'number' ? xhr.status : 0);
          }, 0);
        }
      };
    }

    debug('xhr data %s', this.data);
    xhr.send(this.data);
  } catch (e) {
    // Need to defer since .create() is called directly fhrom the constructor
    // and thus the 'error' event can only be only bound *after* this exception
    // occurs.  Therefore, also, we cannot throw here at all.
    setTimeout(function () {
      self.onError(e);
    }, 0);
    return;
  }

  if (typeof document !== 'undefined') {
    this.index = Request.requestsCount++;
    Request.requests[this.index] = this;
  }
};

/**
 * Called upon successful response.
 *
 * @api private
 */

Request.prototype.onSuccess = function () {
  this.emit('success');
  this.cleanup();
};

/**
 * Called if we have data.
 *
 * @api private
 */

Request.prototype.onData = function (data) {
  this.emit('data', data);
  this.onSuccess();
};

/**
 * Called upon error.
 *
 * @api private
 */

Request.prototype.onError = function (err) {
  this.emit('error', err);
  this.cleanup(true);
};

/**
 * Cleans up house.
 *
 * @api private
 */

Request.prototype.cleanup = function (fromError) {
  if ('undefined' === typeof this.xhr || null === this.xhr) {
    return;
  }
  // xmlhttprequest
  if (this.hasXDR()) {
    this.xhr.onload = this.xhr.onerror = empty;
  } else {
    this.xhr.onreadystatechange = empty;
  }

  if (fromError) {
    try {
      this.xhr.abort();
    } catch (e) {}
  }

  if (typeof document !== 'undefined') {
    delete Request.requests[this.index];
  }

  this.xhr = null;
};

/**
 * Called upon load.
 *
 * @api private
 */

Request.prototype.onLoad = function () {
  var data;
  try {
    var contentType;
    try {
      contentType = this.xhr.getResponseHeader('Content-Type');
    } catch (e) {}
    if (contentType === 'application/octet-stream' || contentType === 'application/octet-stream; charset=UTF-8') {
      data = this.xhr.response || this.xhr.responseText;
    } else {
      data = this.xhr.responseText;
    }
  } catch (e) {
    this.onError(e);
  }
  if (null != data) {
    this.onData(data);
  }
};

/**
 * Check if it has XDomainRequest.
 *
 * @api private
 */

Request.prototype.hasXDR = function () {
  return typeof XDomainRequest !== 'undefined' && !this.xs && this.enablesXDR;
};

/**
 * Aborts the request.
 *
 * @api public
 */

Request.prototype.abort = function () {
  this.cleanup();
};

/**
 * Aborts pending requests when unloading the window. This is needed to prevent
 * memory leaks (e.g. when using IE) and to ensure that no spurious error is
 * emitted.
 */

Request.requestsCount = 0;
Request.requests = {};

if (typeof document !== 'undefined') {
  if (typeof attachEvent === 'function') {
    attachEvent('onunload', unloadHandler);
  } else if (typeof addEventListener === 'function') {
    var terminationEvent = 'onpagehide' in globalThis ? 'pagehide' : 'unload';
    addEventListener(terminationEvent, unloadHandler, false);
  }
}

function unloadHandler () {
  for (var i in Request.requests) {
    if (Request.requests.hasOwnProperty(i)) {
      Request.requests[i].abort();
    }
  }
}


/***/ },

/***/ "../../../node_modules/engine.io-client/lib/transports/polling.js"
/*!************************************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/transports/polling.js ***!
  \************************************************************************/
(module, __unused_webpack_exports, __webpack_require__) {

/**
 * Module dependencies.
 */

var Transport = __webpack_require__(/*! ../transport */ "../../../node_modules/engine.io-client/lib/transport.js");
var parseqs = __webpack_require__(/*! parseqs */ "../../../node_modules/parseqs/index.js");
var parser = __webpack_require__(/*! engine.io-parser */ "../../../node_modules/engine.io-parser/lib/browser.js");
var inherit = __webpack_require__(/*! component-inherit */ "../../../node_modules/component-inherit/index.js");
var yeast = __webpack_require__(/*! yeast */ "../../../node_modules/yeast/index.js");
var debug = __webpack_require__(/*! debug */ "../../../node_modules/engine.io-client/node_modules/debug/src/browser.js")('engine.io-client:polling');

/**
 * Module exports.
 */

module.exports = Polling;

/**
 * Is XHR2 supported?
 */

var hasXHR2 = (function () {
  var XMLHttpRequest = __webpack_require__(/*! ./xmlhttprequest */ "../../../node_modules/engine.io-client/lib/transports/xmlhttprequest.browser.js");
  var xhr = new XMLHttpRequest({ xdomain: false });
  return null != xhr.responseType;
})();

/**
 * Polling interface.
 *
 * @param {Object} opts
 * @api private
 */

function Polling (opts) {
  var forceBase64 = (opts && opts.forceBase64);
  if (!hasXHR2 || forceBase64) {
    this.supportsBinary = false;
  }
  Transport.call(this, opts);
}

/**
 * Inherits from Transport.
 */

inherit(Polling, Transport);

/**
 * Transport name.
 */

Polling.prototype.name = 'polling';

/**
 * Opens the socket (triggers polling). We write a PING message to determine
 * when the transport is open.
 *
 * @api private
 */

Polling.prototype.doOpen = function () {
  this.poll();
};

/**
 * Pauses polling.
 *
 * @param {Function} callback upon buffers are flushed and transport is paused
 * @api private
 */

Polling.prototype.pause = function (onPause) {
  var self = this;

  this.readyState = 'pausing';

  function pause () {
    debug('paused');
    self.readyState = 'paused';
    onPause();
  }

  if (this.polling || !this.writable) {
    var total = 0;

    if (this.polling) {
      debug('we are currently polling - waiting to pause');
      total++;
      this.once('pollComplete', function () {
        debug('pre-pause polling complete');
        --total || pause();
      });
    }

    if (!this.writable) {
      debug('we are currently writing - waiting to pause');
      total++;
      this.once('drain', function () {
        debug('pre-pause writing complete');
        --total || pause();
      });
    }
  } else {
    pause();
  }
};

/**
 * Starts polling cycle.
 *
 * @api public
 */

Polling.prototype.poll = function () {
  debug('polling');
  this.polling = true;
  this.doPoll();
  this.emit('poll');
};

/**
 * Overloads onData to detect payloads.
 *
 * @api private
 */

Polling.prototype.onData = function (data) {
  var self = this;
  debug('polling got data %s', data);
  var callback = function (packet, index, total) {
    // if its the first message we consider the transport open
    if ('opening' === self.readyState && packet.type === 'open') {
      self.onOpen();
    }

    // if its a close packet, we close the ongoing requests
    if ('close' === packet.type) {
      self.onClose();
      return false;
    }

    // otherwise bypass onData and handle the message
    self.onPacket(packet);
  };

  // decode payload
  parser.decodePayload(data, this.socket.binaryType, callback);

  // if an event did not trigger closing
  if ('closed' !== this.readyState) {
    // if we got data we're not polling
    this.polling = false;
    this.emit('pollComplete');

    if ('open' === this.readyState) {
      this.poll();
    } else {
      debug('ignoring poll - transport state "%s"', this.readyState);
    }
  }
};

/**
 * For polling, send a close packet.
 *
 * @api private
 */

Polling.prototype.doClose = function () {
  var self = this;

  function close () {
    debug('writing close packet');
    self.write([{ type: 'close' }]);
  }

  if ('open' === this.readyState) {
    debug('transport open - closing');
    close();
  } else {
    // in case we're trying to close while
    // handshaking is in progress (GH-164)
    debug('transport not open - deferring close');
    this.once('open', close);
  }
};

/**
 * Writes a packets payload.
 *
 * @param {Array} data packets
 * @param {Function} drain callback
 * @api private
 */

Polling.prototype.write = function (packets) {
  var self = this;
  this.writable = false;
  var callbackfn = function () {
    self.writable = true;
    self.emit('drain');
  };

  parser.encodePayload(packets, this.supportsBinary, function (data) {
    self.doWrite(data, callbackfn);
  });
};

/**
 * Generates uri for connection.
 *
 * @api private
 */

Polling.prototype.uri = function () {
  var query = this.query || {};
  var schema = this.secure ? 'https' : 'http';
  var port = '';

  // cache busting is forced
  if (false !== this.timestampRequests) {
    query[this.timestampParam] = yeast();
  }

  if (!this.supportsBinary && !query.sid) {
    query.b64 = 1;
  }

  query = parseqs.encode(query);

  // avoid port if default for schema
  if (this.port && (('https' === schema && Number(this.port) !== 443) ||
     ('http' === schema && Number(this.port) !== 80))) {
    port = ':' + this.port;
  }

  // prepend ? to query
  if (query.length) {
    query = '?' + query;
  }

  var ipv6 = this.hostname.indexOf(':') !== -1;
  return schema + '://' + (ipv6 ? '[' + this.hostname + ']' : this.hostname) + port + this.path + query;
};


/***/ },

/***/ "../../../node_modules/engine.io-client/lib/transports/websocket.js"
/*!**************************************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/transports/websocket.js ***!
  \**************************************************************************/
(module, __unused_webpack_exports, __webpack_require__) {

/**
 * Module dependencies.
 */

var Transport = __webpack_require__(/*! ../transport */ "../../../node_modules/engine.io-client/lib/transport.js");
var parser = __webpack_require__(/*! engine.io-parser */ "../../../node_modules/engine.io-parser/lib/browser.js");
var parseqs = __webpack_require__(/*! parseqs */ "../../../node_modules/parseqs/index.js");
var inherit = __webpack_require__(/*! component-inherit */ "../../../node_modules/component-inherit/index.js");
var yeast = __webpack_require__(/*! yeast */ "../../../node_modules/yeast/index.js");
var debug = __webpack_require__(/*! debug */ "../../../node_modules/engine.io-client/node_modules/debug/src/browser.js")('engine.io-client:websocket');

var BrowserWebSocket, NodeWebSocket;

if (typeof WebSocket !== 'undefined') {
  BrowserWebSocket = WebSocket;
} else if (typeof self !== 'undefined') {
  BrowserWebSocket = self.WebSocket || self.MozWebSocket;
}

if (typeof window === 'undefined') {
  try {
    NodeWebSocket = __webpack_require__(/*! ws */ "?f27d");
  } catch (e) { }
}

/**
 * Get either the `WebSocket` or `MozWebSocket` globals
 * in the browser or try to resolve WebSocket-compatible
 * interface exposed by `ws` for Node-like environment.
 */

var WebSocketImpl = BrowserWebSocket || NodeWebSocket;

/**
 * Module exports.
 */

module.exports = WS;

/**
 * WebSocket transport constructor.
 *
 * @api {Object} connection options
 * @api public
 */

function WS (opts) {
  var forceBase64 = (opts && opts.forceBase64);
  if (forceBase64) {
    this.supportsBinary = false;
  }
  this.perMessageDeflate = opts.perMessageDeflate;
  this.usingBrowserWebSocket = BrowserWebSocket && !opts.forceNode;
  this.protocols = opts.protocols;
  if (!this.usingBrowserWebSocket) {
    WebSocketImpl = NodeWebSocket;
  }
  Transport.call(this, opts);
}

/**
 * Inherits from Transport.
 */

inherit(WS, Transport);

/**
 * Transport name.
 *
 * @api public
 */

WS.prototype.name = 'websocket';

/*
 * WebSockets support binary
 */

WS.prototype.supportsBinary = true;

/**
 * Opens socket.
 *
 * @api private
 */

WS.prototype.doOpen = function () {
  if (!this.check()) {
    // let probe timeout
    return;
  }

  var uri = this.uri();
  var protocols = this.protocols;

  var opts = {};

  if (!this.isReactNative) {
    opts.agent = this.agent;
    opts.perMessageDeflate = this.perMessageDeflate;

    // SSL options for Node.js client
    opts.pfx = this.pfx;
    opts.key = this.key;
    opts.passphrase = this.passphrase;
    opts.cert = this.cert;
    opts.ca = this.ca;
    opts.ciphers = this.ciphers;
    opts.rejectUnauthorized = this.rejectUnauthorized;
  }

  if (this.extraHeaders) {
    opts.headers = this.extraHeaders;
  }
  if (this.localAddress) {
    opts.localAddress = this.localAddress;
  }

  try {
    this.ws =
      this.usingBrowserWebSocket && !this.isReactNative
        ? protocols
          ? new WebSocketImpl(uri, protocols)
          : new WebSocketImpl(uri)
        : new WebSocketImpl(uri, protocols, opts);
  } catch (err) {
    return this.emit('error', err);
  }

  if (this.ws.binaryType === undefined) {
    this.supportsBinary = false;
  }

  if (this.ws.supports && this.ws.supports.binary) {
    this.supportsBinary = true;
    this.ws.binaryType = 'nodebuffer';
  } else {
    this.ws.binaryType = 'arraybuffer';
  }

  this.addEventListeners();
};

/**
 * Adds event listeners to the socket
 *
 * @api private
 */

WS.prototype.addEventListeners = function () {
  var self = this;

  this.ws.onopen = function () {
    self.onOpen();
  };
  this.ws.onclose = function () {
    self.onClose();
  };
  this.ws.onmessage = function (ev) {
    self.onData(ev.data);
  };
  this.ws.onerror = function (e) {
    self.onError('websocket error', e);
  };
};

/**
 * Writes data to socket.
 *
 * @param {Array} array of packets.
 * @api private
 */

WS.prototype.write = function (packets) {
  var self = this;
  this.writable = false;

  // encodePacket efficient as it uses WS framing
  // no need for encodePayload
  var total = packets.length;
  for (var i = 0, l = total; i < l; i++) {
    (function (packet) {
      parser.encodePacket(packet, self.supportsBinary, function (data) {
        if (!self.usingBrowserWebSocket) {
          // always create a new object (GH-437)
          var opts = {};
          if (packet.options) {
            opts.compress = packet.options.compress;
          }

          if (self.perMessageDeflate) {
            var len = 'string' === typeof data ? Buffer.byteLength(data) : data.length;
            if (len < self.perMessageDeflate.threshold) {
              opts.compress = false;
            }
          }
        }

        // Sometimes the websocket has already been closed but the browser didn't
        // have a chance of informing us about it yet, in that case send will
        // throw an error
        try {
          if (self.usingBrowserWebSocket) {
            // TypeError is thrown when passing the second argument on Safari
            self.ws.send(data);
          } else {
            self.ws.send(data, opts);
          }
        } catch (e) {
          debug('websocket closed before onclose event');
        }

        --total || done();
      });
    })(packets[i]);
  }

  function done () {
    self.emit('flush');

    // fake drain
    // defer to next tick to allow Socket to clear writeBuffer
    setTimeout(function () {
      self.writable = true;
      self.emit('drain');
    }, 0);
  }
};

/**
 * Called upon close
 *
 * @api private
 */

WS.prototype.onClose = function () {
  Transport.prototype.onClose.call(this);
};

/**
 * Closes socket.
 *
 * @api private
 */

WS.prototype.doClose = function () {
  if (typeof this.ws !== 'undefined') {
    this.ws.onerror = function () {};
    this.ws.close();
  }
};

/**
 * Generates uri for connection.
 *
 * @api private
 */

WS.prototype.uri = function () {
  var query = this.query || {};
  var schema = this.secure ? 'wss' : 'ws';
  var port = '';

  // avoid port if default for schema
  if (this.port && (('wss' === schema && Number(this.port) !== 443) ||
    ('ws' === schema && Number(this.port) !== 80))) {
    port = ':' + this.port;
  }

  // append timestamp to URI
  if (this.timestampRequests) {
    query[this.timestampParam] = yeast();
  }

  // communicate binary support capabilities
  if (!this.supportsBinary) {
    query.b64 = 1;
  }

  query = parseqs.encode(query);

  // prepend ? to query
  if (query.length) {
    query = '?' + query;
  }

  var ipv6 = this.hostname.indexOf(':') !== -1;
  return schema + '://' + (ipv6 ? '[' + this.hostname + ']' : this.hostname) + port + this.path + query;
};

/**
 * Feature detection for WebSocket.
 *
 * @return {Boolean} whether this transport is available.
 * @api public
 */

WS.prototype.check = function () {
  return !!WebSocketImpl && !('__initialize' in WebSocketImpl && this.name === WS.prototype.name);
};


/***/ },

/***/ "../../../node_modules/engine.io-client/lib/transports/xmlhttprequest.browser.js"
/*!***************************************************************************************!*\
  !*** ../../../node_modules/engine.io-client/lib/transports/xmlhttprequest.browser.js ***!
  \***************************************************************************************/
(module, __unused_webpack_exports, __webpack_require__) {

// browser shim for xmlhttprequest module

var hasCORS = __webpack_require__(/*! has-cors */ "../../../node_modules/has-cors/index.js");
var globalThis = __webpack_require__(/*! ../globalThis */ "../../../node_modules/engine.io-client/lib/globalThis.browser.js");

module.exports = function (opts) {
  var xdomain = opts.xdomain;

  // scheme must be same when usign XDomainRequest
  // http://blogs.msdn.com/b/ieinternals/archive/2010/05/13/xdomainrequest-restrictions-limitations-and-workarounds.aspx
  var xscheme = opts.xscheme;

  // XDomainRequest has a flow of not sending cookie, therefore it should be disabled as a default.
  // https://github.com/Automattic/engine.io-client/pull/217
  var enablesXDR = opts.enablesXDR;

  // XMLHttpRequest can be disabled on IE
  try {
    if ('undefined' !== typeof XMLHttpRequest && (!xdomain || hasCORS)) {
      return new XMLHttpRequest();
    }
  } catch (e) { }

  // Use XDomainRequest for IE8 if enablesXDR is true
  // because loading bar keeps flashing when using jsonp-polling
  // https://github.com/yujiosaka/socke.io-ie8-loading-example
  try {
    if ('undefined' !== typeof XDomainRequest && !xscheme && enablesXDR) {
      return new XDomainRequest();
    }
  } catch (e) { }

  if (!xdomain) {
    try {
      return new globalThis[['Active'].concat('Object').join('X')]('Microsoft.XMLHTTP');
    } catch (e) { }
  }
};


/***/ },

/***/ "../../../node_modules/engine.io-client/node_modules/debug/src/browser.js"
/*!********************************************************************************!*\
  !*** ../../../node_modules/engine.io-client/node_modules/debug/src/browser.js ***!
  \********************************************************************************/
(module, exports, __webpack_require__) {

/**
 * This is the web browser implementation of `debug()`.
 *
 * Expose `debug()` as the module.
 */

exports = module.exports = __webpack_require__(/*! ./debug */ "../../../node_modules/engine.io-client/node_modules/debug/src/debug.js");
exports.log = log;
exports.formatArgs = formatArgs;
exports.save = save;
exports.load = load;
exports.useColors = useColors;
exports.storage = 'undefined' != typeof chrome
               && 'undefined' != typeof chrome.storage
                  ? chrome.storage.local
                  : localstorage();

/**
 * Colors.
 */

exports.colors = [
  '#0000CC', '#0000FF', '#0033CC', '#0033FF', '#0066CC', '#0066FF', '#0099CC',
  '#0099FF', '#00CC00', '#00CC33', '#00CC66', '#00CC99', '#00CCCC', '#00CCFF',
  '#3300CC', '#3300FF', '#3333CC', '#3333FF', '#3366CC', '#3366FF', '#3399CC',
  '#3399FF', '#33CC00', '#33CC33', '#33CC66', '#33CC99', '#33CCCC', '#33CCFF',
  '#6600CC', '#6600FF', '#6633CC', '#6633FF', '#66CC00', '#66CC33', '#9900CC',
  '#9900FF', '#9933CC', '#9933FF', '#99CC00', '#99CC33', '#CC0000', '#CC0033',
  '#CC0066', '#CC0099', '#CC00CC', '#CC00FF', '#CC3300', '#CC3333', '#CC3366',
  '#CC3399', '#CC33CC', '#CC33FF', '#CC6600', '#CC6633', '#CC9900', '#CC9933',
  '#CCCC00', '#CCCC33', '#FF0000', '#FF0033', '#FF0066', '#FF0099', '#FF00CC',
  '#FF00FF', '#FF3300', '#FF3333', '#FF3366', '#FF3399', '#FF33CC', '#FF33FF',
  '#FF6600', '#FF6633', '#FF9900', '#FF9933', '#FFCC00', '#FFCC33'
];

/**
 * Currently only WebKit-based Web Inspectors, Firefox >= v31,
 * and the Firebug extension (any Firefox version) are known
 * to support "%c" CSS customizations.
 *
 * TODO: add a `localStorage` variable to explicitly enable/disable colors
 */

function useColors() {
  // NB: In an Electron preload script, document will be defined but not fully
  // initialized. Since we know we're in Chrome, we'll just detect this case
  // explicitly
  if (typeof window !== 'undefined' && window.process && window.process.type === 'renderer') {
    return true;
  }

  // Internet Explorer and Edge do not support colors.
  if (typeof navigator !== 'undefined' && navigator.userAgent && navigator.userAgent.toLowerCase().match(/(edge|trident)\/(\d+)/)) {
    return false;
  }

  // is webkit? http://stackoverflow.com/a/16459606/376773
  // document is undefined in react-native: https://github.com/facebook/react-native/pull/1632
  return (typeof document !== 'undefined' && document.documentElement && document.documentElement.style && document.documentElement.style.WebkitAppearance) ||
    // is firebug? http://stackoverflow.com/a/398120/376773
    (typeof window !== 'undefined' && window.console && (window.console.firebug || (window.console.exception && window.console.table))) ||
    // is firefox >= v31?
    // https://developer.mozilla.org/en-US/docs/Tools/Web_Console#Styling_messages
    (typeof navigator !== 'undefined' && navigator.userAgent && navigator.userAgent.toLowerCase().match(/firefox\/(\d+)/) && parseInt(RegExp.$1, 10) >= 31) ||
    // double check webkit in userAgent just in case we are in a worker
    (typeof navigator !== 'undefined' && navigator.userAgent && navigator.userAgent.toLowerCase().match(/applewebkit\/(\d+)/));
}

/**
 * Map %j to `JSON.stringify()`, since no Web Inspectors do that by default.
 */

exports.formatters.j = function(v) {
  try {
    return JSON.stringify(v);
  } catch (err) {
    return '[UnexpectedJSONParseError]: ' + err.message;
  }
};


/**
 * Colorize log arguments if enabled.
 *
 * @api public
 */

function formatArgs(args) {
  var useColors = this.useColors;

  args[0] = (useColors ? '%c' : '')
    + this.namespace
    + (useColors ? ' %c' : ' ')
    + args[0]
    + (useColors ? '%c ' : ' ')
    + '+' + exports.humanize(this.diff);

  if (!useColors) return;

  var c = 'color: ' + this.color;
  args.splice(1, 0, c, 'color: inherit')

  // the final "%c" is somewhat tricky, because there could be other
  // arguments passed either before or after the %c, so we need to
  // figure out the correct index to insert the CSS into
  var index = 0;
  var lastC = 0;
  args[0].replace(/%[a-zA-Z%]/g, function(match) {
    if ('%%' === match) return;
    index++;
    if ('%c' === match) {
      // we only are interested in the *last* %c
      // (the user may have provided their own)
      lastC = index;
    }
  });

  args.splice(lastC, 0, c);
}

/**
 * Invokes `console.log()` when available.
 * No-op when `console.log` is not a "function".
 *
 * @api public
 */

function log() {
  // this hackery is required for IE8/9, where
  // the `console.log` function doesn't have 'apply'
  return 'object' === typeof console
    && console.log
    && Function.prototype.apply.call(console.log, console, arguments);
}

/**
 * Save `namespaces`.
 *
 * @param {String} namespaces
 * @api private
 */

function save(namespaces) {
  try {
    if (null == namespaces) {
      exports.storage.removeItem('debug');
    } else {
      exports.storage.debug = namespaces;
    }
  } catch(e) {}
}

/**
 * Load `namespaces`.
 *
 * @return {String} returns the previously persisted debug modes
 * @api private
 */

function load() {
  var r;
  try {
    r = exports.storage.debug;
  } catch(e) {}

  // If debug isn't set in LS, and we're in Electron, try to load $DEBUG
  if (!r && typeof process !== 'undefined' && 'env' in process) {
    r = process.env.DEBUG;
  }

  return r;
}

/**
 * Enable namespaces listed in `localStorage.debug` initially.
 */

exports.enable(load());

/**
 * Localstorage attempts to return the localstorage.
 *
 * This is necessary because safari throws
 * when a user disables cookies/localstorage
 * and you attempt to access it.
 *
 * @return {LocalStorage}
 * @api private
 */

function localstorage() {
  try {
    return window.localStorage;
  } catch (e) {}
}


/***/ },

/***/ "../../../node_modules/engine.io-client/node_modules/debug/src/debug.js"
/*!******************************************************************************!*\
  !*** ../../../node_modules/engine.io-client/node_modules/debug/src/debug.js ***!
  \******************************************************************************/
(module, exports, __webpack_require__) {


/**
 * This is the common logic for both the Node.js and web browser
 * implementations of `debug()`.
 *
 * Expose `debug()` as the module.
 */

exports = module.exports = createDebug.debug = createDebug['default'] = createDebug;
exports.coerce = coerce;
exports.disable = disable;
exports.enable = enable;
exports.enabled = enabled;
exports.humanize = __webpack_require__(/*! ms */ "../../../node_modules/engine.io-client/node_modules/ms/index.js");

/**
 * Active `debug` instances.
 */
exports.instances = [];

/**
 * The currently active debug mode names, and names to skip.
 */

exports.names = [];
exports.skips = [];

/**
 * Map of special "%n" handling functions, for the debug "format" argument.
 *
 * Valid key names are a single, lower or upper-case letter, i.e. "n" and "N".
 */

exports.formatters = {};

/**
 * Select a color.
 * @param {String} namespace
 * @return {Number}
 * @api private
 */

function selectColor(namespace) {
  var hash = 0, i;

  for (i in namespace) {
    hash  = ((hash << 5) - hash) + namespace.charCodeAt(i);
    hash |= 0; // Convert to 32bit integer
  }

  return exports.colors[Math.abs(hash) % exports.colors.length];
}

/**
 * Create a debugger with the given `namespace`.
 *
 * @param {String} namespace
 * @return {Function}
 * @api public
 */

function createDebug(namespace) {

  var prevTime;

  function debug() {
    // disabled?
    if (!debug.enabled) return;

    var self = debug;

    // set `diff` timestamp
    var curr = +new Date();
    var ms = curr - (prevTime || curr);
    self.diff = ms;
    self.prev = prevTime;
    self.curr = curr;
    prevTime = curr;

    // turn the `arguments` into a proper Array
    var args = new Array(arguments.length);
    for (var i = 0; i < args.length; i++) {
      args[i] = arguments[i];
    }

    args[0] = exports.coerce(args[0]);

    if ('string' !== typeof args[0]) {
      // anything else let's inspect with %O
      args.unshift('%O');
    }

    // apply any `formatters` transformations
    var index = 0;
    args[0] = args[0].replace(/%([a-zA-Z%])/g, function(match, format) {
      // if we encounter an escaped % then don't increase the array index
      if (match === '%%') return match;
      index++;
      var formatter = exports.formatters[format];
      if ('function' === typeof formatter) {
        var val = args[index];
        match = formatter.call(self, val);

        // now we need to remove `args[index]` since it's inlined in the `format`
        args.splice(index, 1);
        index--;
      }
      return match;
    });

    // apply env-specific formatting (colors, etc.)
    exports.formatArgs.call(self, args);

    var logFn = debug.log || exports.log || console.log.bind(console);
    logFn.apply(self, args);
  }

  debug.namespace = namespace;
  debug.enabled = exports.enabled(namespace);
  debug.useColors = exports.useColors();
  debug.color = selectColor(namespace);
  debug.destroy = destroy;

  // env-specific initialization logic for debug instances
  if ('function' === typeof exports.init) {
    exports.init(debug);
  }

  exports.instances.push(debug);

  return debug;
}

function destroy () {
  var index = exports.instances.indexOf(this);
  if (index !== -1) {
    exports.instances.splice(index, 1);
    return true;
  } else {
    return false;
  }
}

/**
 * Enables a debug mode by namespaces. This can include modes
 * separated by a colon and wildcards.
 *
 * @param {String} namespaces
 * @api public
 */

function enable(namespaces) {
  exports.save(namespaces);

  exports.names = [];
  exports.skips = [];

  var i;
  var split = (typeof namespaces === 'string' ? namespaces : '').split(/[\s,]+/);
  var len = split.length;

  for (i = 0; i < len; i++) {
    if (!split[i]) continue; // ignore empty strings
    namespaces = split[i].replace(/\*/g, '.*?');
    if (namespaces[0] === '-') {
      exports.skips.push(new RegExp('^' + namespaces.substr(1) + '$'));
    } else {
      exports.names.push(new RegExp('^' + namespaces + '$'));
    }
  }

  for (i = 0; i < exports.instances.length; i++) {
    var instance = exports.instances[i];
    instance.enabled = exports.enabled(instance.namespace);
  }
}

/**
 * Disable debug output.
 *
 * @api public
 */

function disable() {
  exports.enable('');
}

/**
 * Returns true if the given mode name is enabled, false otherwise.
 *
 * @param {String} name
 * @return {Boolean}
 * @api public
 */

function enabled(name) {
  if (name[name.length - 1] === '*') {
    return true;
  }
  var i, len;
  for (i = 0, len = exports.skips.length; i < len; i++) {
    if (exports.skips[i].test(name)) {
      return false;
    }
  }
  for (i = 0, len = exports.names.length; i < len; i++) {
    if (exports.names[i].test(name)) {
      return true;
    }
  }
  return false;
}

/**
 * Coerce `val`.
 *
 * @param {Mixed} val
 * @return {Mixed}
 * @api private
 */

function coerce(val) {
  if (val instanceof Error) return val.stack || val.message;
  return val;
}


/***/ },

/***/ "../../../node_modules/engine.io-client/node_modules/ms/index.js"
/*!***********************************************************************!*\
  !*** ../../../node_modules/engine.io-client/node_modules/ms/index.js ***!
  \***********************************************************************/
(module) {

/**
 * Helpers.
 */

var s = 1000;
var m = s * 60;
var h = m * 60;
var d = h * 24;
var y = d * 365.25;

/**
 * Parse or format the given `val`.
 *
 * Options:
 *
 *  - `long` verbose formatting [false]
 *
 * @param {String|Number} val
 * @param {Object} [options]
 * @throws {Error} throw an error if val is not a non-empty string or a number
 * @return {String|Number}
 * @api public
 */

module.exports = function(val, options) {
  options = options || {};
  var type = typeof val;
  if (type === 'string' && val.length > 0) {
    return parse(val);
  } else if (type === 'number' && isNaN(val) === false) {
    return options.long ? fmtLong(val) : fmtShort(val);
  }
  throw new Error(
    'val is not a non-empty string or a valid number. val=' +
      JSON.stringify(val)
  );
};

/**
 * Parse the given `str` and return milliseconds.
 *
 * @param {String} str
 * @return {Number}
 * @api private
 */

function parse(str) {
  str = String(str);
  if (str.length > 100) {
    return;
  }
  var match = /^((?:\d+)?\.?\d+) *(milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|years?|yrs?|y)?$/i.exec(
    str
  );
  if (!match) {
    return;
  }
  var n = parseFloat(match[1]);
  var type = (match[2] || 'ms').toLowerCase();
  switch (type) {
    case 'years':
    case 'year':
    case 'yrs':
    case 'yr':
    case 'y':
      return n * y;
    case 'days':
    case 'day':
    case 'd':
      return n * d;
    case 'hours':
    case 'hour':
    case 'hrs':
    case 'hr':
    case 'h':
      return n * h;
    case 'minutes':
    case 'minute':
    case 'mins':
    case 'min':
    case 'm':
      return n * m;
    case 'seconds':
    case 'second':
    case 'secs':
    case 'sec':
    case 's':
      return n * s;
    case 'milliseconds':
    case 'millisecond':
    case 'msecs':
    case 'msec':
    case 'ms':
      return n;
    default:
      return undefined;
  }
}

/**
 * Short format for `ms`.
 *
 * @param {Number} ms
 * @return {String}
 * @api private
 */

function fmtShort(ms) {
  if (ms >= d) {
    return Math.round(ms / d) + 'd';
  }
  if (ms >= h) {
    return Math.round(ms / h) + 'h';
  }
  if (ms >= m) {
    return Math.round(ms / m) + 'm';
  }
  if (ms >= s) {
    return Math.round(ms / s) + 's';
  }
  return ms + 'ms';
}

/**
 * Long format for `ms`.
 *
 * @param {Number} ms
 * @return {String}
 * @api private
 */

function fmtLong(ms) {
  return plural(ms, d, 'day') ||
    plural(ms, h, 'hour') ||
    plural(ms, m, 'minute') ||
    plural(ms, s, 'second') ||
    ms + ' ms';
}

/**
 * Pluralization helper.
 */

function plural(ms, n, name) {
  if (ms < n) {
    return;
  }
  if (ms < n * 1.5) {
    return Math.floor(ms / n) + ' ' + name;
  }
  return Math.ceil(ms / n) + ' ' + name + 's';
}


/***/ },

/***/ "../../../node_modules/engine.io-parser/lib/browser.js"
/*!*************************************************************!*\
  !*** ../../../node_modules/engine.io-parser/lib/browser.js ***!
  \*************************************************************/
(__unused_webpack_module, exports, __webpack_require__) {

/**
 * Module dependencies.
 */

var keys = __webpack_require__(/*! ./keys */ "../../../node_modules/engine.io-parser/lib/keys.js");
var hasBinary = __webpack_require__(/*! has-binary2 */ "../../../node_modules/has-binary2/index.js");
var sliceBuffer = __webpack_require__(/*! arraybuffer.slice */ "../../../node_modules/arraybuffer.slice/index.js");
var after = __webpack_require__(/*! after */ "../../../node_modules/after/index.js");
var utf8 = __webpack_require__(/*! ./utf8 */ "../../../node_modules/engine.io-parser/lib/utf8.js");

var base64encoder;
if (typeof ArrayBuffer !== 'undefined') {
  base64encoder = __webpack_require__(/*! base64-arraybuffer */ "../../../node_modules/base64-arraybuffer/lib/base64-arraybuffer.js");
}

/**
 * Check if we are running an android browser. That requires us to use
 * ArrayBuffer with polling transports...
 *
 * http://ghinda.net/jpeg-blob-ajax-android/
 */

var isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

/**
 * Check if we are running in PhantomJS.
 * Uploading a Blob with PhantomJS does not work correctly, as reported here:
 * https://github.com/ariya/phantomjs/issues/11395
 * @type boolean
 */
var isPhantomJS = typeof navigator !== 'undefined' && /PhantomJS/i.test(navigator.userAgent);

/**
 * When true, avoids using Blobs to encode payloads.
 * @type boolean
 */
var dontSendBlobs = isAndroid || isPhantomJS;

/**
 * Current protocol version.
 */

exports.protocol = 3;

/**
 * Packet types.
 */

var packets = exports.packets = {
    open:     0    // non-ws
  , close:    1    // non-ws
  , ping:     2
  , pong:     3
  , message:  4
  , upgrade:  5
  , noop:     6
};

var packetslist = keys(packets);

/**
 * Premade error packet.
 */

var err = { type: 'error', data: 'parser error' };

/**
 * Create a blob api even for blob builder when vendor prefixes exist
 */

var Blob = __webpack_require__(/*! blob */ "../../../node_modules/blob/index.js");

/**
 * Encodes a packet.
 *
 *     <packet type id> [ <data> ]
 *
 * Example:
 *
 *     5hello world
 *     3
 *     4
 *
 * Binary is encoded in an identical principle
 *
 * @api private
 */

exports.encodePacket = function (packet, supportsBinary, utf8encode, callback) {
  if (typeof supportsBinary === 'function') {
    callback = supportsBinary;
    supportsBinary = false;
  }

  if (typeof utf8encode === 'function') {
    callback = utf8encode;
    utf8encode = null;
  }

  var data = (packet.data === undefined)
    ? undefined
    : packet.data.buffer || packet.data;

  if (typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer) {
    return encodeArrayBuffer(packet, supportsBinary, callback);
  } else if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return encodeBlob(packet, supportsBinary, callback);
  }

  // might be an object with { base64: true, data: dataAsBase64String }
  if (data && data.base64) {
    return encodeBase64Object(packet, callback);
  }

  // Sending data as a utf-8 string
  var encoded = packets[packet.type];

  // data fragment is optional
  if (undefined !== packet.data) {
    encoded += utf8encode ? utf8.encode(String(packet.data), { strict: false }) : String(packet.data);
  }

  return callback('' + encoded);

};

function encodeBase64Object(packet, callback) {
  // packet data is an object { base64: true, data: dataAsBase64String }
  var message = 'b' + exports.packets[packet.type] + packet.data.data;
  return callback(message);
}

/**
 * Encode packet helpers for binary types
 */

function encodeArrayBuffer(packet, supportsBinary, callback) {
  if (!supportsBinary) {
    return exports.encodeBase64Packet(packet, callback);
  }

  var data = packet.data;
  var contentArray = new Uint8Array(data);
  var resultBuffer = new Uint8Array(1 + data.byteLength);

  resultBuffer[0] = packets[packet.type];
  for (var i = 0; i < contentArray.length; i++) {
    resultBuffer[i+1] = contentArray[i];
  }

  return callback(resultBuffer.buffer);
}

function encodeBlobAsArrayBuffer(packet, supportsBinary, callback) {
  if (!supportsBinary) {
    return exports.encodeBase64Packet(packet, callback);
  }

  var fr = new FileReader();
  fr.onload = function() {
    exports.encodePacket({ type: packet.type, data: fr.result }, supportsBinary, true, callback);
  };
  return fr.readAsArrayBuffer(packet.data);
}

function encodeBlob(packet, supportsBinary, callback) {
  if (!supportsBinary) {
    return exports.encodeBase64Packet(packet, callback);
  }

  if (dontSendBlobs) {
    return encodeBlobAsArrayBuffer(packet, supportsBinary, callback);
  }

  var length = new Uint8Array(1);
  length[0] = packets[packet.type];
  var blob = new Blob([length.buffer, packet.data]);

  return callback(blob);
}

/**
 * Encodes a packet with binary data in a base64 string
 *
 * @param {Object} packet, has `type` and `data`
 * @return {String} base64 encoded message
 */

exports.encodeBase64Packet = function(packet, callback) {
  var message = 'b' + exports.packets[packet.type];
  if (typeof Blob !== 'undefined' && packet.data instanceof Blob) {
    var fr = new FileReader();
    fr.onload = function() {
      var b64 = fr.result.split(',')[1];
      callback(message + b64);
    };
    return fr.readAsDataURL(packet.data);
  }

  var b64data;
  try {
    b64data = String.fromCharCode.apply(null, new Uint8Array(packet.data));
  } catch (e) {
    // iPhone Safari doesn't let you apply with typed arrays
    var typed = new Uint8Array(packet.data);
    var basic = new Array(typed.length);
    for (var i = 0; i < typed.length; i++) {
      basic[i] = typed[i];
    }
    b64data = String.fromCharCode.apply(null, basic);
  }
  message += btoa(b64data);
  return callback(message);
};

/**
 * Decodes a packet. Changes format to Blob if requested.
 *
 * @return {Object} with `type` and `data` (if any)
 * @api private
 */

exports.decodePacket = function (data, binaryType, utf8decode) {
  if (data === undefined) {
    return err;
  }
  // String data
  if (typeof data === 'string') {
    if (data.charAt(0) === 'b') {
      return exports.decodeBase64Packet(data.substr(1), binaryType);
    }

    if (utf8decode) {
      data = tryDecode(data);
      if (data === false) {
        return err;
      }
    }
    var type = data.charAt(0);

    if (Number(type) != type || !packetslist[type]) {
      return err;
    }

    if (data.length > 1) {
      return { type: packetslist[type], data: data.substring(1) };
    } else {
      return { type: packetslist[type] };
    }
  }

  var asArray = new Uint8Array(data);
  var type = asArray[0];
  var rest = sliceBuffer(data, 1);
  if (Blob && binaryType === 'blob') {
    rest = new Blob([rest]);
  }
  return { type: packetslist[type], data: rest };
};

function tryDecode(data) {
  try {
    data = utf8.decode(data, { strict: false });
  } catch (e) {
    return false;
  }
  return data;
}

/**
 * Decodes a packet encoded in a base64 string
 *
 * @param {String} base64 encoded message
 * @return {Object} with `type` and `data` (if any)
 */

exports.decodeBase64Packet = function(msg, binaryType) {
  var type = packetslist[msg.charAt(0)];
  if (!base64encoder) {
    return { type: type, data: { base64: true, data: msg.substr(1) } };
  }

  var data = base64encoder.decode(msg.substr(1));

  if (binaryType === 'blob' && Blob) {
    data = new Blob([data]);
  }

  return { type: type, data: data };
};

/**
 * Encodes multiple messages (payload).
 *
 *     <length>:data
 *
 * Example:
 *
 *     11:hello world2:hi
 *
 * If any contents are binary, they will be encoded as base64 strings. Base64
 * encoded strings are marked with a b before the length specifier
 *
 * @param {Array} packets
 * @api private
 */

exports.encodePayload = function (packets, supportsBinary, callback) {
  if (typeof supportsBinary === 'function') {
    callback = supportsBinary;
    supportsBinary = null;
  }

  var isBinary = hasBinary(packets);

  if (supportsBinary && isBinary) {
    if (Blob && !dontSendBlobs) {
      return exports.encodePayloadAsBlob(packets, callback);
    }

    return exports.encodePayloadAsArrayBuffer(packets, callback);
  }

  if (!packets.length) {
    return callback('0:');
  }

  function setLengthHeader(message) {
    return message.length + ':' + message;
  }

  function encodeOne(packet, doneCallback) {
    exports.encodePacket(packet, !isBinary ? false : supportsBinary, false, function(message) {
      doneCallback(null, setLengthHeader(message));
    });
  }

  map(packets, encodeOne, function(err, results) {
    return callback(results.join(''));
  });
};

/**
 * Async array map using after
 */

function map(ary, each, done) {
  var result = new Array(ary.length);
  var next = after(ary.length, done);

  var eachWithIndex = function(i, el, cb) {
    each(el, function(error, msg) {
      result[i] = msg;
      cb(error, result);
    });
  };

  for (var i = 0; i < ary.length; i++) {
    eachWithIndex(i, ary[i], next);
  }
}

/*
 * Decodes data when a payload is maybe expected. Possible binary contents are
 * decoded from their base64 representation
 *
 * @param {String} data, callback method
 * @api public
 */

exports.decodePayload = function (data, binaryType, callback) {
  if (typeof data !== 'string') {
    return exports.decodePayloadAsBinary(data, binaryType, callback);
  }

  if (typeof binaryType === 'function') {
    callback = binaryType;
    binaryType = null;
  }

  var packet;
  if (data === '') {
    // parser error - ignoring payload
    return callback(err, 0, 1);
  }

  var length = '', n, msg;

  for (var i = 0, l = data.length; i < l; i++) {
    var chr = data.charAt(i);

    if (chr !== ':') {
      length += chr;
      continue;
    }

    if (length === '' || (length != (n = Number(length)))) {
      // parser error - ignoring payload
      return callback(err, 0, 1);
    }

    msg = data.substr(i + 1, n);

    if (length != msg.length) {
      // parser error - ignoring payload
      return callback(err, 0, 1);
    }

    if (msg.length) {
      packet = exports.decodePacket(msg, binaryType, false);

      if (err.type === packet.type && err.data === packet.data) {
        // parser error in individual packet - ignoring payload
        return callback(err, 0, 1);
      }

      var ret = callback(packet, i + n, l);
      if (false === ret) return;
    }

    // advance cursor
    i += n;
    length = '';
  }

  if (length !== '') {
    // parser error - ignoring payload
    return callback(err, 0, 1);
  }

};

/**
 * Encodes multiple messages (payload) as binary.
 *
 * <1 = binary, 0 = string><number from 0-9><number from 0-9>[...]<number
 * 255><data>
 *
 * Example:
 * 1 3 255 1 2 3, if the binary contents are interpreted as 8 bit integers
 *
 * @param {Array} packets
 * @return {ArrayBuffer} encoded payload
 * @api private
 */

exports.encodePayloadAsArrayBuffer = function(packets, callback) {
  if (!packets.length) {
    return callback(new ArrayBuffer(0));
  }

  function encodeOne(packet, doneCallback) {
    exports.encodePacket(packet, true, true, function(data) {
      return doneCallback(null, data);
    });
  }

  map(packets, encodeOne, function(err, encodedPackets) {
    var totalLength = encodedPackets.reduce(function(acc, p) {
      var len;
      if (typeof p === 'string'){
        len = p.length;
      } else {
        len = p.byteLength;
      }
      return acc + len.toString().length + len + 2; // string/binary identifier + separator = 2
    }, 0);

    var resultArray = new Uint8Array(totalLength);

    var bufferIndex = 0;
    encodedPackets.forEach(function(p) {
      var isString = typeof p === 'string';
      var ab = p;
      if (isString) {
        var view = new Uint8Array(p.length);
        for (var i = 0; i < p.length; i++) {
          view[i] = p.charCodeAt(i);
        }
        ab = view.buffer;
      }

      if (isString) { // not true binary
        resultArray[bufferIndex++] = 0;
      } else { // true binary
        resultArray[bufferIndex++] = 1;
      }

      var lenStr = ab.byteLength.toString();
      for (var i = 0; i < lenStr.length; i++) {
        resultArray[bufferIndex++] = parseInt(lenStr[i]);
      }
      resultArray[bufferIndex++] = 255;

      var view = new Uint8Array(ab);
      for (var i = 0; i < view.length; i++) {
        resultArray[bufferIndex++] = view[i];
      }
    });

    return callback(resultArray.buffer);
  });
};

/**
 * Encode as Blob
 */

exports.encodePayloadAsBlob = function(packets, callback) {
  function encodeOne(packet, doneCallback) {
    exports.encodePacket(packet, true, true, function(encoded) {
      var binaryIdentifier = new Uint8Array(1);
      binaryIdentifier[0] = 1;
      if (typeof encoded === 'string') {
        var view = new Uint8Array(encoded.length);
        for (var i = 0; i < encoded.length; i++) {
          view[i] = encoded.charCodeAt(i);
        }
        encoded = view.buffer;
        binaryIdentifier[0] = 0;
      }

      var len = (encoded instanceof ArrayBuffer)
        ? encoded.byteLength
        : encoded.size;

      var lenStr = len.toString();
      var lengthAry = new Uint8Array(lenStr.length + 1);
      for (var i = 0; i < lenStr.length; i++) {
        lengthAry[i] = parseInt(lenStr[i]);
      }
      lengthAry[lenStr.length] = 255;

      if (Blob) {
        var blob = new Blob([binaryIdentifier.buffer, lengthAry.buffer, encoded]);
        doneCallback(null, blob);
      }
    });
  }

  map(packets, encodeOne, function(err, results) {
    return callback(new Blob(results));
  });
};

/*
 * Decodes data when a payload is maybe expected. Strings are decoded by
 * interpreting each byte as a key code for entries marked to start with 0. See
 * description of encodePayloadAsBinary
 *
 * @param {ArrayBuffer} data, callback method
 * @api public
 */

exports.decodePayloadAsBinary = function (data, binaryType, callback) {
  if (typeof binaryType === 'function') {
    callback = binaryType;
    binaryType = null;
  }

  var bufferTail = data;
  var buffers = [];

  while (bufferTail.byteLength > 0) {
    var tailArray = new Uint8Array(bufferTail);
    var isString = tailArray[0] === 0;
    var msgLength = '';

    for (var i = 1; ; i++) {
      if (tailArray[i] === 255) break;

      // 310 = char length of Number.MAX_VALUE
      if (msgLength.length > 310) {
        return callback(err, 0, 1);
      }

      msgLength += tailArray[i];
    }

    bufferTail = sliceBuffer(bufferTail, 2 + msgLength.length);
    msgLength = parseInt(msgLength);

    var msg = sliceBuffer(bufferTail, 0, msgLength);
    if (isString) {
      try {
        msg = String.fromCharCode.apply(null, new Uint8Array(msg));
      } catch (e) {
        // iPhone Safari doesn't let you apply to typed arrays
        var typed = new Uint8Array(msg);
        msg = '';
        for (var i = 0; i < typed.length; i++) {
          msg += String.fromCharCode(typed[i]);
        }
      }
    }

    buffers.push(msg);
    bufferTail = sliceBuffer(bufferTail, msgLength);
  }

  var total = buffers.length;
  buffers.forEach(function(buffer, i) {
    callback(exports.decodePacket(buffer, binaryType, true), i, total);
  });
};


/***/ },

/***/ "../../../node_modules/engine.io-parser/lib/keys.js"
/*!**********************************************************!*\
  !*** ../../../node_modules/engine.io-parser/lib/keys.js ***!
  \**********************************************************/
(module) {


/**
 * Gets the keys for an object.
 *
 * @return {Array} keys
 * @api private
 */

module.exports = Object.keys || function keys (obj){
  var arr = [];
  var has = Object.prototype.hasOwnProperty;

  for (var i in obj) {
    if (has.call(obj, i)) {
      arr.push(i);
    }
  }
  return arr;
};


/***/ },

/***/ "../../../node_modules/engine.io-parser/lib/utf8.js"
/*!**********************************************************!*\
  !*** ../../../node_modules/engine.io-parser/lib/utf8.js ***!
  \**********************************************************/
(module) {

/*! https://mths.be/utf8js v2.1.2 by @mathias */

var stringFromCharCode = String.fromCharCode;

// Taken from https://mths.be/punycode
function ucs2decode(string) {
	var output = [];
	var counter = 0;
	var length = string.length;
	var value;
	var extra;
	while (counter < length) {
		value = string.charCodeAt(counter++);
		if (value >= 0xD800 && value <= 0xDBFF && counter < length) {
			// high surrogate, and there is a next character
			extra = string.charCodeAt(counter++);
			if ((extra & 0xFC00) == 0xDC00) { // low surrogate
				output.push(((value & 0x3FF) << 10) + (extra & 0x3FF) + 0x10000);
			} else {
				// unmatched surrogate; only append this code unit, in case the next
				// code unit is the high surrogate of a surrogate pair
				output.push(value);
				counter--;
			}
		} else {
			output.push(value);
		}
	}
	return output;
}

// Taken from https://mths.be/punycode
function ucs2encode(array) {
	var length = array.length;
	var index = -1;
	var value;
	var output = '';
	while (++index < length) {
		value = array[index];
		if (value > 0xFFFF) {
			value -= 0x10000;
			output += stringFromCharCode(value >>> 10 & 0x3FF | 0xD800);
			value = 0xDC00 | value & 0x3FF;
		}
		output += stringFromCharCode(value);
	}
	return output;
}

function checkScalarValue(codePoint, strict) {
	if (codePoint >= 0xD800 && codePoint <= 0xDFFF) {
		if (strict) {
			throw Error(
				'Lone surrogate U+' + codePoint.toString(16).toUpperCase() +
				' is not a scalar value'
			);
		}
		return false;
	}
	return true;
}
/*--------------------------------------------------------------------------*/

function createByte(codePoint, shift) {
	return stringFromCharCode(((codePoint >> shift) & 0x3F) | 0x80);
}

function encodeCodePoint(codePoint, strict) {
	if ((codePoint & 0xFFFFFF80) == 0) { // 1-byte sequence
		return stringFromCharCode(codePoint);
	}
	var symbol = '';
	if ((codePoint & 0xFFFFF800) == 0) { // 2-byte sequence
		symbol = stringFromCharCode(((codePoint >> 6) & 0x1F) | 0xC0);
	}
	else if ((codePoint & 0xFFFF0000) == 0) { // 3-byte sequence
		if (!checkScalarValue(codePoint, strict)) {
			codePoint = 0xFFFD;
		}
		symbol = stringFromCharCode(((codePoint >> 12) & 0x0F) | 0xE0);
		symbol += createByte(codePoint, 6);
	}
	else if ((codePoint & 0xFFE00000) == 0) { // 4-byte sequence
		symbol = stringFromCharCode(((codePoint >> 18) & 0x07) | 0xF0);
		symbol += createByte(codePoint, 12);
		symbol += createByte(codePoint, 6);
	}
	symbol += stringFromCharCode((codePoint & 0x3F) | 0x80);
	return symbol;
}

function utf8encode(string, opts) {
	opts = opts || {};
	var strict = false !== opts.strict;

	var codePoints = ucs2decode(string);
	var length = codePoints.length;
	var index = -1;
	var codePoint;
	var byteString = '';
	while (++index < length) {
		codePoint = codePoints[index];
		byteString += encodeCodePoint(codePoint, strict);
	}
	return byteString;
}

/*--------------------------------------------------------------------------*/

function readContinuationByte() {
	if (byteIndex >= byteCount) {
		throw Error('Invalid byte index');
	}

	var continuationByte = byteArray[byteIndex] & 0xFF;
	byteIndex++;

	if ((continuationByte & 0xC0) == 0x80) {
		return continuationByte & 0x3F;
	}

	// If we end up here, it’s not a continuation byte
	throw Error('Invalid continuation byte');
}

function decodeSymbol(strict) {
	var byte1;
	var byte2;
	var byte3;
	var byte4;
	var codePoint;

	if (byteIndex > byteCount) {
		throw Error('Invalid byte index');
	}

	if (byteIndex == byteCount) {
		return false;
	}

	// Read first byte
	byte1 = byteArray[byteIndex] & 0xFF;
	byteIndex++;

	// 1-byte sequence (no continuation bytes)
	if ((byte1 & 0x80) == 0) {
		return byte1;
	}

	// 2-byte sequence
	if ((byte1 & 0xE0) == 0xC0) {
		byte2 = readContinuationByte();
		codePoint = ((byte1 & 0x1F) << 6) | byte2;
		if (codePoint >= 0x80) {
			return codePoint;
		} else {
			throw Error('Invalid continuation byte');
		}
	}

	// 3-byte sequence (may include unpaired surrogates)
	if ((byte1 & 0xF0) == 0xE0) {
		byte2 = readContinuationByte();
		byte3 = readContinuationByte();
		codePoint = ((byte1 & 0x0F) << 12) | (byte2 << 6) | byte3;
		if (codePoint >= 0x0800) {
			return checkScalarValue(codePoint, strict) ? codePoint : 0xFFFD;
		} else {
			throw Error('Invalid continuation byte');
		}
	}

	// 4-byte sequence
	if ((byte1 & 0xF8) == 0xF0) {
		byte2 = readContinuationByte();
		byte3 = readContinuationByte();
		byte4 = readContinuationByte();
		codePoint = ((byte1 & 0x07) << 0x12) | (byte2 << 0x0C) |
			(byte3 << 0x06) | byte4;
		if (codePoint >= 0x010000 && codePoint <= 0x10FFFF) {
			return codePoint;
		}
	}

	throw Error('Invalid UTF-8 detected');
}

var byteArray;
var byteCount;
var byteIndex;
function utf8decode(byteString, opts) {
	opts = opts || {};
	var strict = false !== opts.strict;

	byteArray = ucs2decode(byteString);
	byteCount = byteArray.length;
	byteIndex = 0;
	var codePoints = [];
	var tmp;
	while ((tmp = decodeSymbol(strict)) !== false) {
		codePoints.push(tmp);
	}
	return ucs2encode(codePoints);
}

module.exports = {
	version: '2.1.2',
	encode: utf8encode,
	decode: utf8decode
};


/***/ },

/***/ "../../../node_modules/has-binary2/index.js"
/*!**************************************************!*\
  !*** ../../../node_modules/has-binary2/index.js ***!
  \**************************************************/
(module, __unused_webpack_exports, __webpack_require__) {

/* global Blob File */

/*
 * Module requirements.
 */

var isArray = __webpack_require__(/*! isarray */ "../../../node_modules/isarray/index.js");

var toString = Object.prototype.toString;
var withNativeBlob = typeof Blob === 'function' ||
                        typeof Blob !== 'undefined' && toString.call(Blob) === '[object BlobConstructor]';
var withNativeFile = typeof File === 'function' ||
                        typeof File !== 'undefined' && toString.call(File) === '[object FileConstructor]';

/**
 * Module exports.
 */

module.exports = hasBinary;

/**
 * Checks for binary data.
 *
 * Supports Buffer, ArrayBuffer, Blob and File.
 *
 * @param {Object} anything
 * @api public
 */

function hasBinary (obj) {
  if (!obj || typeof obj !== 'object') {
    return false;
  }

  if (isArray(obj)) {
    for (var i = 0, l = obj.length; i < l; i++) {
      if (hasBinary(obj[i])) {
        return true;
      }
    }
    return false;
  }

  if ((typeof Buffer === 'function' && Buffer.isBuffer && Buffer.isBuffer(obj)) ||
    (typeof ArrayBuffer === 'function' && obj instanceof ArrayBuffer) ||
    (withNativeBlob && obj instanceof Blob) ||
    (withNativeFile && obj instanceof File)
  ) {
    return true;
  }

  // see: https://github.com/Automattic/has-binary/pull/4
  if (obj.toJSON && typeof obj.toJSON === 'function' && arguments.length === 1) {
    return hasBinary(obj.toJSON(), true);
  }

  for (var key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key) && hasBinary(obj[key])) {
      return true;
    }
  }

  return false;
}


/***/ },

/***/ "../../../node_modules/has-cors/index.js"
/*!***********************************************!*\
  !*** ../../../node_modules/has-cors/index.js ***!
  \***********************************************/
(module) {


/**
 * Module exports.
 *
 * Logic borrowed from Modernizr:
 *
 *   - https://github.com/Modernizr/Modernizr/blob/master/feature-detects/cors.js
 */

try {
  module.exports = typeof XMLHttpRequest !== 'undefined' &&
    'withCredentials' in new XMLHttpRequest();
} catch (err) {
  // if XMLHttp support is disabled in IE then it will throw
  // when trying to create
  module.exports = false;
}


/***/ },

/***/ "../../../node_modules/indexof/index.js"
/*!**********************************************!*\
  !*** ../../../node_modules/indexof/index.js ***!
  \**********************************************/
(module) {


var indexOf = [].indexOf;

module.exports = function(arr, obj){
  if (indexOf) return arr.indexOf(obj);
  for (var i = 0; i < arr.length; ++i) {
    if (arr[i] === obj) return i;
  }
  return -1;
};

/***/ },

/***/ "../../../node_modules/isarray/index.js"
/*!**********************************************!*\
  !*** ../../../node_modules/isarray/index.js ***!
  \**********************************************/
(module) {

var toString = {}.toString;

module.exports = Array.isArray || function (arr) {
  return toString.call(arr) == '[object Array]';
};


/***/ },

/***/ "../../../node_modules/parseqs/index.js"
/*!**********************************************!*\
  !*** ../../../node_modules/parseqs/index.js ***!
  \**********************************************/
(__unused_webpack_module, exports) {

/**
 * Compiles a querystring
 * Returns string representation of the object
 *
 * @param {Object}
 * @api private
 */

exports.encode = function (obj) {
  var str = '';

  for (var i in obj) {
    if (obj.hasOwnProperty(i)) {
      if (str.length) str += '&';
      str += encodeURIComponent(i) + '=' + encodeURIComponent(obj[i]);
    }
  }

  return str;
};

/**
 * Parses a simple querystring into an object
 *
 * @param {String} qs
 * @api private
 */

exports.decode = function(qs){
  var qry = {};
  var pairs = qs.split('&');
  for (var i = 0, l = pairs.length; i < l; i++) {
    var pair = pairs[i].split('=');
    qry[decodeURIComponent(pair[0])] = decodeURIComponent(pair[1]);
  }
  return qry;
};


/***/ },

/***/ "../../../node_modules/parseuri/index.js"
/*!***********************************************!*\
  !*** ../../../node_modules/parseuri/index.js ***!
  \***********************************************/
(module) {

/**
 * Parses an URI
 *
 * @author Steven Levithan <stevenlevithan.com> (MIT license)
 * @api private
 */

var re = /^(?:(?![^:@]+:[^:@\/]*@)(http|https|ws|wss):\/\/)?((?:(([^:@]*)(?::([^:@]*))?)?@)?((?:[a-f0-9]{0,4}:){2,7}[a-f0-9]{0,4}|[^:\/?#]*)(?::(\d*))?)(((\/(?:[^?#](?![^?#\/]*\.[^?#\/.]+(?:[?#]|$)))*\/?)?([^?#\/]*))(?:\?([^#]*))?(?:#(.*))?)/;

var parts = [
    'source', 'protocol', 'authority', 'userInfo', 'user', 'password', 'host', 'port', 'relative', 'path', 'directory', 'file', 'query', 'anchor'
];

module.exports = function parseuri(str) {
    var src = str,
        b = str.indexOf('['),
        e = str.indexOf(']');

    if (b != -1 && e != -1) {
        str = str.substring(0, b) + str.substring(b, e).replace(/:/g, ';') + str.substring(e, str.length);
    }

    var m = re.exec(str || ''),
        uri = {},
        i = 14;

    while (i--) {
        uri[parts[i]] = m[i] || '';
    }

    if (b != -1 && e != -1) {
        uri.source = src;
        uri.host = uri.host.substring(1, uri.host.length - 1).replace(/;/g, ':');
        uri.authority = uri.authority.replace('[', '').replace(']', '').replace(/;/g, ':');
        uri.ipv6uri = true;
    }

    uri.pathNames = pathNames(uri, uri['path']);
    uri.queryKey = queryKey(uri, uri['query']);

    return uri;
};

function pathNames(obj, path) {
    var regx = /\/{2,9}/g,
        names = path.replace(regx, "/").split("/");

    if (path.substr(0, 1) == '/' || path.length === 0) {
        names.splice(0, 1);
    }
    if (path.substr(path.length - 1, 1) == '/') {
        names.splice(names.length - 1, 1);
    }

    return names;
}

function queryKey(uri, query) {
    var data = {};

    query.replace(/(?:^|&)([^&=]*)=?([^&]*)/g, function ($0, $1, $2) {
        if ($1) {
            data[$1] = $2;
        }
    });

    return data;
}


/***/ },

/***/ "../../../node_modules/webextension-polyfill/dist/browser-polyfill.js"
/*!****************************************************************************!*\
  !*** ../../../node_modules/webextension-polyfill/dist/browser-polyfill.js ***!
  \****************************************************************************/
(module, exports) {

var __WEBPACK_AMD_DEFINE_FACTORY__, __WEBPACK_AMD_DEFINE_ARRAY__, __WEBPACK_AMD_DEFINE_RESULT__;(function (global, factory) {
  if (true) {
    !(__WEBPACK_AMD_DEFINE_ARRAY__ = [module], __WEBPACK_AMD_DEFINE_FACTORY__ = (factory),
		__WEBPACK_AMD_DEFINE_RESULT__ = (typeof __WEBPACK_AMD_DEFINE_FACTORY__ === 'function' ?
		(__WEBPACK_AMD_DEFINE_FACTORY__.apply(exports, __WEBPACK_AMD_DEFINE_ARRAY__)) : __WEBPACK_AMD_DEFINE_FACTORY__),
		__WEBPACK_AMD_DEFINE_RESULT__ !== undefined && (module.exports = __WEBPACK_AMD_DEFINE_RESULT__));
  } else // removed by dead control flow
{ var mod; }
})(this, function (module) {
  /* webextension-polyfill - v0.5.0 - Thu Sep 26 2019 22:22:26 */
  /* -*- Mode: indent-tabs-mode: nil; js-indent-level: 2 -*- */
  /* vim: set sts=2 sw=2 et tw=80: */
  /* This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at http://mozilla.org/MPL/2.0/. */
  "use strict";

  if (typeof browser === "undefined" || Object.getPrototypeOf(browser) !== Object.prototype) {
    const CHROME_SEND_MESSAGE_CALLBACK_NO_RESPONSE_MESSAGE = "The message port closed before a response was received.";
    const SEND_RESPONSE_DEPRECATION_WARNING = "Returning a Promise is the preferred way to send a reply from an onMessage/onMessageExternal listener, as the sendResponse will be removed from the specs (See https://developer.mozilla.org/docs/Mozilla/Add-ons/WebExtensions/API/runtime/onMessage)";

    // Wrapping the bulk of this polyfill in a one-time-use function is a minor
    // optimization for Firefox. Since Spidermonkey does not fully parse the
    // contents of a function until the first time it's called, and since it will
    // never actually need to be called, this allows the polyfill to be included
    // in Firefox nearly for free.
    const wrapAPIs = extensionAPIs => {
      // NOTE: apiMetadata is associated to the content of the api-metadata.json file
      // at build time by replacing the following "include" with the content of the
      // JSON file.
      const apiMetadata = {
        "alarms": {
          "clear": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "clearAll": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "get": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "getAll": {
            "minArgs": 0,
            "maxArgs": 0
          }
        },
        "bookmarks": {
          "create": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "get": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getChildren": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getRecent": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getSubTree": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getTree": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "move": {
            "minArgs": 2,
            "maxArgs": 2
          },
          "remove": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removeTree": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "search": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "update": {
            "minArgs": 2,
            "maxArgs": 2
          }
        },
        "browserAction": {
          "disable": {
            "minArgs": 0,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          },
          "enable": {
            "minArgs": 0,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          },
          "getBadgeBackgroundColor": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getBadgeText": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getPopup": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getTitle": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "openPopup": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "setBadgeBackgroundColor": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          },
          "setBadgeText": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          },
          "setIcon": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "setPopup": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          },
          "setTitle": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          }
        },
        "browsingData": {
          "remove": {
            "minArgs": 2,
            "maxArgs": 2
          },
          "removeCache": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removeCookies": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removeDownloads": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removeFormData": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removeHistory": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removeLocalStorage": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removePasswords": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removePluginData": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "settings": {
            "minArgs": 0,
            "maxArgs": 0
          }
        },
        "commands": {
          "getAll": {
            "minArgs": 0,
            "maxArgs": 0
          }
        },
        "contextMenus": {
          "remove": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removeAll": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "update": {
            "minArgs": 2,
            "maxArgs": 2
          }
        },
        "cookies": {
          "get": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getAll": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getAllCookieStores": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "remove": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "set": {
            "minArgs": 1,
            "maxArgs": 1
          }
        },
        "devtools": {
          "inspectedWindow": {
            "eval": {
              "minArgs": 1,
              "maxArgs": 2,
              "singleCallbackArg": false
            }
          },
          "panels": {
            "create": {
              "minArgs": 3,
              "maxArgs": 3,
              "singleCallbackArg": true
            }
          }
        },
        "downloads": {
          "cancel": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "download": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "erase": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getFileIcon": {
            "minArgs": 1,
            "maxArgs": 2
          },
          "open": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          },
          "pause": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removeFile": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "resume": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "search": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "show": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          }
        },
        "extension": {
          "isAllowedFileSchemeAccess": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "isAllowedIncognitoAccess": {
            "minArgs": 0,
            "maxArgs": 0
          }
        },
        "history": {
          "addUrl": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "deleteAll": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "deleteRange": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "deleteUrl": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getVisits": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "search": {
            "minArgs": 1,
            "maxArgs": 1
          }
        },
        "i18n": {
          "detectLanguage": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getAcceptLanguages": {
            "minArgs": 0,
            "maxArgs": 0
          }
        },
        "identity": {
          "launchWebAuthFlow": {
            "minArgs": 1,
            "maxArgs": 1
          }
        },
        "idle": {
          "queryState": {
            "minArgs": 1,
            "maxArgs": 1
          }
        },
        "management": {
          "get": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getAll": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "getSelf": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "setEnabled": {
            "minArgs": 2,
            "maxArgs": 2
          },
          "uninstallSelf": {
            "minArgs": 0,
            "maxArgs": 1
          }
        },
        "notifications": {
          "clear": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "create": {
            "minArgs": 1,
            "maxArgs": 2
          },
          "getAll": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "getPermissionLevel": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "update": {
            "minArgs": 2,
            "maxArgs": 2
          }
        },
        "pageAction": {
          "getPopup": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getTitle": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "hide": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          },
          "setIcon": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "setPopup": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          },
          "setTitle": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          },
          "show": {
            "minArgs": 1,
            "maxArgs": 1,
            "fallbackToNoCallback": true
          }
        },
        "permissions": {
          "contains": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getAll": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "remove": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "request": {
            "minArgs": 1,
            "maxArgs": 1
          }
        },
        "runtime": {
          "getBackgroundPage": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "getPlatformInfo": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "openOptionsPage": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "requestUpdateCheck": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "sendMessage": {
            "minArgs": 1,
            "maxArgs": 3
          },
          "sendNativeMessage": {
            "minArgs": 2,
            "maxArgs": 2
          },
          "setUninstallURL": {
            "minArgs": 1,
            "maxArgs": 1
          }
        },
        "sessions": {
          "getDevices": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "getRecentlyClosed": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "restore": {
            "minArgs": 0,
            "maxArgs": 1
          }
        },
        "storage": {
          "local": {
            "clear": {
              "minArgs": 0,
              "maxArgs": 0
            },
            "get": {
              "minArgs": 0,
              "maxArgs": 1
            },
            "getBytesInUse": {
              "minArgs": 0,
              "maxArgs": 1
            },
            "remove": {
              "minArgs": 1,
              "maxArgs": 1
            },
            "set": {
              "minArgs": 1,
              "maxArgs": 1
            }
          },
          "managed": {
            "get": {
              "minArgs": 0,
              "maxArgs": 1
            },
            "getBytesInUse": {
              "minArgs": 0,
              "maxArgs": 1
            }
          },
          "sync": {
            "clear": {
              "minArgs": 0,
              "maxArgs": 0
            },
            "get": {
              "minArgs": 0,
              "maxArgs": 1
            },
            "getBytesInUse": {
              "minArgs": 0,
              "maxArgs": 1
            },
            "remove": {
              "minArgs": 1,
              "maxArgs": 1
            },
            "set": {
              "minArgs": 1,
              "maxArgs": 1
            }
          }
        },
        "tabs": {
          "captureVisibleTab": {
            "minArgs": 0,
            "maxArgs": 2
          },
          "create": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "detectLanguage": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "discard": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "duplicate": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "executeScript": {
            "minArgs": 1,
            "maxArgs": 2
          },
          "get": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getCurrent": {
            "minArgs": 0,
            "maxArgs": 0
          },
          "getZoom": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "getZoomSettings": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "highlight": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "insertCSS": {
            "minArgs": 1,
            "maxArgs": 2
          },
          "move": {
            "minArgs": 2,
            "maxArgs": 2
          },
          "query": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "reload": {
            "minArgs": 0,
            "maxArgs": 2
          },
          "remove": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "removeCSS": {
            "minArgs": 1,
            "maxArgs": 2
          },
          "sendMessage": {
            "minArgs": 2,
            "maxArgs": 3
          },
          "setZoom": {
            "minArgs": 1,
            "maxArgs": 2
          },
          "setZoomSettings": {
            "minArgs": 1,
            "maxArgs": 2
          },
          "update": {
            "minArgs": 1,
            "maxArgs": 2
          }
        },
        "topSites": {
          "get": {
            "minArgs": 0,
            "maxArgs": 0
          }
        },
        "webNavigation": {
          "getAllFrames": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "getFrame": {
            "minArgs": 1,
            "maxArgs": 1
          }
        },
        "webRequest": {
          "handlerBehaviorChanged": {
            "minArgs": 0,
            "maxArgs": 0
          }
        },
        "windows": {
          "create": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "get": {
            "minArgs": 1,
            "maxArgs": 2
          },
          "getAll": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "getCurrent": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "getLastFocused": {
            "minArgs": 0,
            "maxArgs": 1
          },
          "remove": {
            "minArgs": 1,
            "maxArgs": 1
          },
          "update": {
            "minArgs": 2,
            "maxArgs": 2
          }
        }
      };

      if (Object.keys(apiMetadata).length === 0) {
        throw new Error("api-metadata.json has not been included in browser-polyfill");
      }

      /**
       * A WeakMap subclass which creates and stores a value for any key which does
       * not exist when accessed, but behaves exactly as an ordinary WeakMap
       * otherwise.
       *
       * @param {function} createItem
       *        A function which will be called in order to create the value for any
       *        key which does not exist, the first time it is accessed. The
       *        function receives, as its only argument, the key being created.
       */
      class DefaultWeakMap extends WeakMap {
        constructor(createItem, items = undefined) {
          super(items);
          this.createItem = createItem;
        }

        get(key) {
          if (!this.has(key)) {
            this.set(key, this.createItem(key));
          }

          return super.get(key);
        }
      }

      /**
       * Returns true if the given object is an object with a `then` method, and can
       * therefore be assumed to behave as a Promise.
       *
       * @param {*} value The value to test.
       * @returns {boolean} True if the value is thenable.
       */
      const isThenable = value => {
        return value && typeof value === "object" && typeof value.then === "function";
      };

      /**
       * Creates and returns a function which, when called, will resolve or reject
       * the given promise based on how it is called:
       *
       * - If, when called, `chrome.runtime.lastError` contains a non-null object,
       *   the promise is rejected with that value.
       * - If the function is called with exactly one argument, the promise is
       *   resolved to that value.
       * - Otherwise, the promise is resolved to an array containing all of the
       *   function's arguments.
       *
       * @param {object} promise
       *        An object containing the resolution and rejection functions of a
       *        promise.
       * @param {function} promise.resolve
       *        The promise's resolution function.
       * @param {function} promise.rejection
       *        The promise's rejection function.
       * @param {object} metadata
       *        Metadata about the wrapped method which has created the callback.
       * @param {integer} metadata.maxResolvedArgs
       *        The maximum number of arguments which may be passed to the
       *        callback created by the wrapped async function.
       *
       * @returns {function}
       *        The generated callback function.
       */
      const makeCallback = (promise, metadata) => {
        return (...callbackArgs) => {
          if (extensionAPIs.runtime.lastError) {
            promise.reject(extensionAPIs.runtime.lastError);
          } else if (metadata.singleCallbackArg || callbackArgs.length <= 1 && metadata.singleCallbackArg !== false) {
            promise.resolve(callbackArgs[0]);
          } else {
            promise.resolve(callbackArgs);
          }
        };
      };

      const pluralizeArguments = numArgs => numArgs == 1 ? "argument" : "arguments";

      /**
       * Creates a wrapper function for a method with the given name and metadata.
       *
       * @param {string} name
       *        The name of the method which is being wrapped.
       * @param {object} metadata
       *        Metadata about the method being wrapped.
       * @param {integer} metadata.minArgs
       *        The minimum number of arguments which must be passed to the
       *        function. If called with fewer than this number of arguments, the
       *        wrapper will raise an exception.
       * @param {integer} metadata.maxArgs
       *        The maximum number of arguments which may be passed to the
       *        function. If called with more than this number of arguments, the
       *        wrapper will raise an exception.
       * @param {integer} metadata.maxResolvedArgs
       *        The maximum number of arguments which may be passed to the
       *        callback created by the wrapped async function.
       *
       * @returns {function(object, ...*)}
       *       The generated wrapper function.
       */
      const wrapAsyncFunction = (name, metadata) => {
        return function asyncFunctionWrapper(target, ...args) {
          if (args.length < metadata.minArgs) {
            throw new Error(`Expected at least ${metadata.minArgs} ${pluralizeArguments(metadata.minArgs)} for ${name}(), got ${args.length}`);
          }

          if (args.length > metadata.maxArgs) {
            throw new Error(`Expected at most ${metadata.maxArgs} ${pluralizeArguments(metadata.maxArgs)} for ${name}(), got ${args.length}`);
          }

          return new Promise((resolve, reject) => {
            if (metadata.fallbackToNoCallback) {
              // This API method has currently no callback on Chrome, but it return a promise on Firefox,
              // and so the polyfill will try to call it with a callback first, and it will fallback
              // to not passing the callback if the first call fails.
              try {
                target[name](...args, makeCallback({ resolve, reject }, metadata));
              } catch (cbError) {
                console.warn(`${name} API method doesn't seem to support the callback parameter, ` + "falling back to call it without a callback: ", cbError);

                target[name](...args);

                // Update the API method metadata, so that the next API calls will not try to
                // use the unsupported callback anymore.
                metadata.fallbackToNoCallback = false;
                metadata.noCallback = true;

                resolve();
              }
            } else if (metadata.noCallback) {
              target[name](...args);
              resolve();
            } else {
              target[name](...args, makeCallback({ resolve, reject }, metadata));
            }
          });
        };
      };

      /**
       * Wraps an existing method of the target object, so that calls to it are
       * intercepted by the given wrapper function. The wrapper function receives,
       * as its first argument, the original `target` object, followed by each of
       * the arguments passed to the original method.
       *
       * @param {object} target
       *        The original target object that the wrapped method belongs to.
       * @param {function} method
       *        The method being wrapped. This is used as the target of the Proxy
       *        object which is created to wrap the method.
       * @param {function} wrapper
       *        The wrapper function which is called in place of a direct invocation
       *        of the wrapped method.
       *
       * @returns {Proxy<function>}
       *        A Proxy object for the given method, which invokes the given wrapper
       *        method in its place.
       */
      const wrapMethod = (target, method, wrapper) => {
        return new Proxy(method, {
          apply(targetMethod, thisObj, args) {
            return wrapper.call(thisObj, target, ...args);
          }
        });
      };

      let hasOwnProperty = Function.call.bind(Object.prototype.hasOwnProperty);

      /**
       * Wraps an object in a Proxy which intercepts and wraps certain methods
       * based on the given `wrappers` and `metadata` objects.
       *
       * @param {object} target
       *        The target object to wrap.
       *
       * @param {object} [wrappers = {}]
       *        An object tree containing wrapper functions for special cases. Any
       *        function present in this object tree is called in place of the
       *        method in the same location in the `target` object tree. These
       *        wrapper methods are invoked as described in {@see wrapMethod}.
       *
       * @param {object} [metadata = {}]
       *        An object tree containing metadata used to automatically generate
       *        Promise-based wrapper functions for asynchronous. Any function in
       *        the `target` object tree which has a corresponding metadata object
       *        in the same location in the `metadata` tree is replaced with an
       *        automatically-generated wrapper function, as described in
       *        {@see wrapAsyncFunction}
       *
       * @returns {Proxy<object>}
       */
      const wrapObject = (target, wrappers = {}, metadata = {}) => {
        let cache = Object.create(null);
        let handlers = {
          has(proxyTarget, prop) {
            return prop in target || prop in cache;
          },

          get(proxyTarget, prop, receiver) {
            if (prop in cache) {
              return cache[prop];
            }

            if (!(prop in target)) {
              return undefined;
            }

            let value = target[prop];

            if (typeof value === "function") {
              // This is a method on the underlying object. Check if we need to do
              // any wrapping.

              if (typeof wrappers[prop] === "function") {
                // We have a special-case wrapper for this method.
                value = wrapMethod(target, target[prop], wrappers[prop]);
              } else if (hasOwnProperty(metadata, prop)) {
                // This is an async method that we have metadata for. Create a
                // Promise wrapper for it.
                let wrapper = wrapAsyncFunction(prop, metadata[prop]);
                value = wrapMethod(target, target[prop], wrapper);
              } else {
                // This is a method that we don't know or care about. Return the
                // original method, bound to the underlying object.
                value = value.bind(target);
              }
            } else if (typeof value === "object" && value !== null && (hasOwnProperty(wrappers, prop) || hasOwnProperty(metadata, prop))) {
              // This is an object that we need to do some wrapping for the children
              // of. Create a sub-object wrapper for it with the appropriate child
              // metadata.
              value = wrapObject(value, wrappers[prop], metadata[prop]);
            } else {
              // We don't need to do any wrapping for this property,
              // so just forward all access to the underlying object.
              Object.defineProperty(cache, prop, {
                configurable: true,
                enumerable: true,
                get() {
                  return target[prop];
                },
                set(value) {
                  target[prop] = value;
                }
              });

              return value;
            }

            cache[prop] = value;
            return value;
          },

          set(proxyTarget, prop, value, receiver) {
            if (prop in cache) {
              cache[prop] = value;
            } else {
              target[prop] = value;
            }
            return true;
          },

          defineProperty(proxyTarget, prop, desc) {
            return Reflect.defineProperty(cache, prop, desc);
          },

          deleteProperty(proxyTarget, prop) {
            return Reflect.deleteProperty(cache, prop);
          }
        };

        // Per contract of the Proxy API, the "get" proxy handler must return the
        // original value of the target if that value is declared read-only and
        // non-configurable. For this reason, we create an object with the
        // prototype set to `target` instead of using `target` directly.
        // Otherwise we cannot return a custom object for APIs that
        // are declared read-only and non-configurable, such as `chrome.devtools`.
        //
        // The proxy handlers themselves will still use the original `target`
        // instead of the `proxyTarget`, so that the methods and properties are
        // dereferenced via the original targets.
        let proxyTarget = Object.create(target);
        return new Proxy(proxyTarget, handlers);
      };

      /**
       * Creates a set of wrapper functions for an event object, which handles
       * wrapping of listener functions that those messages are passed.
       *
       * A single wrapper is created for each listener function, and stored in a
       * map. Subsequent calls to `addListener`, `hasListener`, or `removeListener`
       * retrieve the original wrapper, so that  attempts to remove a
       * previously-added listener work as expected.
       *
       * @param {DefaultWeakMap<function, function>} wrapperMap
       *        A DefaultWeakMap object which will create the appropriate wrapper
       *        for a given listener function when one does not exist, and retrieve
       *        an existing one when it does.
       *
       * @returns {object}
       */
      const wrapEvent = wrapperMap => ({
        addListener(target, listener, ...args) {
          target.addListener(wrapperMap.get(listener), ...args);
        },

        hasListener(target, listener) {
          return target.hasListener(wrapperMap.get(listener));
        },

        removeListener(target, listener) {
          target.removeListener(wrapperMap.get(listener));
        }
      });

      // Keep track if the deprecation warning has been logged at least once.
      let loggedSendResponseDeprecationWarning = false;

      const onMessageWrappers = new DefaultWeakMap(listener => {
        if (typeof listener !== "function") {
          return listener;
        }

        /**
         * Wraps a message listener function so that it may send responses based on
         * its return value, rather than by returning a sentinel value and calling a
         * callback. If the listener function returns a Promise, the response is
         * sent when the promise either resolves or rejects.
         *
         * @param {*} message
         *        The message sent by the other end of the channel.
         * @param {object} sender
         *        Details about the sender of the message.
         * @param {function(*)} sendResponse
         *        A callback which, when called with an arbitrary argument, sends
         *        that value as a response.
         * @returns {boolean}
         *        True if the wrapped listener returned a Promise, which will later
         *        yield a response. False otherwise.
         */
        return function onMessage(message, sender, sendResponse) {
          let didCallSendResponse = false;

          let wrappedSendResponse;
          let sendResponsePromise = new Promise(resolve => {
            wrappedSendResponse = function (response) {
              if (!loggedSendResponseDeprecationWarning) {
                console.warn(SEND_RESPONSE_DEPRECATION_WARNING, new Error().stack);
                loggedSendResponseDeprecationWarning = true;
              }
              didCallSendResponse = true;
              resolve(response);
            };
          });

          let result;
          try {
            result = listener(message, sender, wrappedSendResponse);
          } catch (err) {
            result = Promise.reject(err);
          }

          const isResultThenable = result !== true && isThenable(result);

          // If the listener didn't returned true or a Promise, or called
          // wrappedSendResponse synchronously, we can exit earlier
          // because there will be no response sent from this listener.
          if (result !== true && !isResultThenable && !didCallSendResponse) {
            return false;
          }

          // A small helper to send the message if the promise resolves
          // and an error if the promise rejects (a wrapped sendMessage has
          // to translate the message into a resolved promise or a rejected
          // promise).
          const sendPromisedResult = promise => {
            promise.then(msg => {
              // send the message value.
              sendResponse(msg);
            }, error => {
              // Send a JSON representation of the error if the rejected value
              // is an instance of error, or the object itself otherwise.
              let message;
              if (error && (error instanceof Error || typeof error.message === "string")) {
                message = error.message;
              } else {
                message = "An unexpected error occurred";
              }

              sendResponse({
                __mozWebExtensionPolyfillReject__: true,
                message
              });
            }).catch(err => {
              // Print an error on the console if unable to send the response.
              console.error("Failed to send onMessage rejected reply", err);
            });
          };

          // If the listener returned a Promise, send the resolved value as a
          // result, otherwise wait the promise related to the wrappedSendResponse
          // callback to resolve and send it as a response.
          if (isResultThenable) {
            sendPromisedResult(result);
          } else {
            sendPromisedResult(sendResponsePromise);
          }

          // Let Chrome know that the listener is replying.
          return true;
        };
      });

      const wrappedSendMessageCallback = ({ reject, resolve }, reply) => {
        if (extensionAPIs.runtime.lastError) {
          // Detect when none of the listeners replied to the sendMessage call and resolve
          // the promise to undefined as in Firefox.
          // See https://github.com/mozilla/webextension-polyfill/issues/130
          if (extensionAPIs.runtime.lastError.message === CHROME_SEND_MESSAGE_CALLBACK_NO_RESPONSE_MESSAGE) {
            resolve();
          } else {
            reject(extensionAPIs.runtime.lastError);
          }
        } else if (reply && reply.__mozWebExtensionPolyfillReject__) {
          // Convert back the JSON representation of the error into
          // an Error instance.
          reject(new Error(reply.message));
        } else {
          resolve(reply);
        }
      };

      const wrappedSendMessage = (name, metadata, apiNamespaceObj, ...args) => {
        if (args.length < metadata.minArgs) {
          throw new Error(`Expected at least ${metadata.minArgs} ${pluralizeArguments(metadata.minArgs)} for ${name}(), got ${args.length}`);
        }

        if (args.length > metadata.maxArgs) {
          throw new Error(`Expected at most ${metadata.maxArgs} ${pluralizeArguments(metadata.maxArgs)} for ${name}(), got ${args.length}`);
        }

        return new Promise((resolve, reject) => {
          const wrappedCb = wrappedSendMessageCallback.bind(null, { resolve, reject });
          args.push(wrappedCb);
          apiNamespaceObj.sendMessage(...args);
        });
      };

      const staticWrappers = {
        runtime: {
          onMessage: wrapEvent(onMessageWrappers),
          onMessageExternal: wrapEvent(onMessageWrappers),
          sendMessage: wrappedSendMessage.bind(null, "sendMessage", { minArgs: 1, maxArgs: 3 })
        },
        tabs: {
          sendMessage: wrappedSendMessage.bind(null, "sendMessage", { minArgs: 2, maxArgs: 3 })
        }
      };
      const settingMetadata = {
        clear: { minArgs: 1, maxArgs: 1 },
        get: { minArgs: 1, maxArgs: 1 },
        set: { minArgs: 1, maxArgs: 1 }
      };
      apiMetadata.privacy = {
        network: {
          networkPredictionEnabled: settingMetadata,
          webRTCIPHandlingPolicy: settingMetadata
        },
        services: {
          passwordSavingEnabled: settingMetadata
        },
        websites: {
          hyperlinkAuditingEnabled: settingMetadata,
          referrersEnabled: settingMetadata
        }
      };

      return wrapObject(extensionAPIs, staticWrappers, apiMetadata);
    };

    if (typeof chrome != "object" || !chrome || !chrome.runtime || !chrome.runtime.id) {
      throw new Error("This script should only be loaded in a browser extension.");
    }

    // The build process adds a UMD wrapper around this file, which makes the
    // `module` variable available.
    module.exports = wrapAPIs(chrome);
  } else {
    module.exports = browser;
  }
});
//# sourceMappingURL=browser-polyfill.js.map


/***/ },

/***/ "../../../node_modules/yeast/index.js"
/*!********************************************!*\
  !*** ../../../node_modules/yeast/index.js ***!
  \********************************************/
(module) {

"use strict";


var alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'.split('')
  , length = 64
  , map = {}
  , seed = 0
  , i = 0
  , prev;

/**
 * Return a string representing the specified number.
 *
 * @param {Number} num The number to convert.
 * @returns {String} The string representation of the number.
 * @api public
 */
function encode(num) {
  var encoded = '';

  do {
    encoded = alphabet[num % length] + encoded;
    num = Math.floor(num / length);
  } while (num > 0);

  return encoded;
}

/**
 * Return the integer value specified by the given string.
 *
 * @param {String} str The string to convert.
 * @returns {Number} The integer value represented by the string.
 * @api public
 */
function decode(str) {
  var decoded = 0;

  for (i = 0; i < str.length; i++) {
    decoded = decoded * length + map[str.charAt(i)];
  }

  return decoded;
}

/**
 * Yeast: A tiny growing id generator.
 *
 * @returns {String} A unique id.
 * @api public
 */
function yeast() {
  var now = encode(+new Date());

  if (now !== prev) return seed = 0, prev = now;
  return now +'.'+ encode(seed++);
}

//
// Map each character to its index.
//
for (; i < length; i++) map[alphabet[i]] = i;

//
// Expose the `yeast`, `encode` and `decode` functions.
//
yeast.encode = encode;
yeast.decode = decode;
module.exports = yeast;


/***/ },

/***/ "?f27d"
/*!********************!*\
  !*** ws (ignored) ***!
  \********************/
() {

/* (ignored) */

/***/ }

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Check if module exists (development only)
/******/ 		if (__webpack_modules__[moduleId] === undefined) {
/******/ 			var e = new Error("Cannot find module '" + moduleId + "'");
/******/ 			e.code = 'MODULE_NOT_FOUND';
/******/ 			throw e;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId].call(module.exports, module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/compat get default export */
/******/ 	(() => {
/******/ 		// getDefaultExport function for compatibility with non-harmony modules
/******/ 		__webpack_require__.n = (module) => {
/******/ 			var getter = module && module.__esModule ?
/******/ 				() => (module['default']) :
/******/ 				() => (module);
/******/ 			__webpack_require__.d(getter, { a: getter });
/******/ 			return getter;
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/define property getters */
/******/ 	(() => {
/******/ 		// define getter functions for harmony exports
/******/ 		__webpack_require__.d = (exports, definition) => {
/******/ 			for(var key in definition) {
/******/ 				if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 					Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 				}
/******/ 			}
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	(() => {
/******/ 		__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop))
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	(() => {
/******/ 		// define __esModule on exports
/******/ 		__webpack_require__.r = (exports) => {
/******/ 			if(typeof Symbol !== 'undefined' && Symbol.toStringTag) {
/******/ 				Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 			}
/******/ 			Object.defineProperty(exports, '__esModule', { value: true });
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be in strict mode.
(() => {
"use strict";
/*!*****************************!*\
  !*** ./background/index.ts ***!
  \*****************************/
__webpack_require__.r(__webpack_exports__);
/* harmony import */ var engine_io_client__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! engine.io-client */ "../../../node_modules/engine.io-client/lib/index.js");
/* harmony import */ var engine_io_client__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(engine_io_client__WEBPACK_IMPORTED_MODULE_0__);
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! webextension-polyfill */ "../../../node_modules/webextension-polyfill/dist/browser-polyfill.js");
/* harmony import */ var webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default = /*#__PURE__*/__webpack_require__.n(webextension_polyfill__WEBPACK_IMPORTED_MODULE_1__);
/* harmony import */ var _recorder__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! ./recorder */ "./background/recorder.ts");
/* harmony import */ var _window_session__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! ./window-session */ "./background/window-session.ts");
/* harmony import */ var _select__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! ./select */ "./background/select.ts");
/* harmony import */ var _suggestion_engine__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! ./suggestion-engine */ "./background/suggestion-engine.ts");
/* harmony import */ var _edit_history__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! ./edit-history */ "./background/edit-history.ts");
/* harmony import */ var _common_function_model__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! ../common/function-model */ "./common/function-model.ts");
/* harmony import */ var _common_ui_window__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! ../common/ui-window */ "./common/ui-window.ts");
/* harmony import */ var _common_messages__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! ../common/messages */ "./common/messages.ts");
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
// packages/side-recorder/src/background/index.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.
/** The engine.io socket; readyState is missing from its type definitions. *//** A message from the socket server. *//** The studio's state as saved in storage. */const STORAGE_KEY='tms:studioState';let socket=null;let socketListenersReady=false;const windowSession=new _window_session__WEBPACK_IMPORTED_MODULE_3__["default"]();const recordedSteps=[];// The recording's function library (definitions that recorded items call)
const functionLibrary=[];const suggestions=new _suggestion_engine__WEBPACK_IMPORTED_MODULE_5__["default"]();// Undo and redo (TMD-15)
const history=new _edit_history__WEBPACK_IMPORTED_MODULE_6__["default"]();let activeSessionId=null;let isRecording=false;let isPaused=false;let uiWindowId=null;const errorMessage=error=>error&&error.message?error.message:String(error);function getSocket(){if(!socket){// WebSocket only: the default polling transport falls back to JSONP,
// which needs `document` and breaks in Chrome's MV3 service worker.
socket=engine_io_client__WEBPACK_IMPORTED_MODULE_0___default()(globalThis.socketUrl||'ws://localhost:4445',{transports:['websocket']});}const current=socket;if(!socketListenersReady){socketListenersReady=true;current.on('open',()=>{current.on('message',data=>{const{type,payload}=JSON.parse(String(data));if(type==='attach'){attach(payload);}else if(type==='detach'){detach();}else if(type==='select'){selectElement(payload.sessionId,payload.windowName).then(result=>{return current.send(JSON.stringify({type:'select',payload:{result}}));}).catch(error=>{return current.send(JSON.stringify({type:'select',payload:{error:true,message:errorMessage(error)}}));});}else if(type==='cancelSelect'){(0,_select__WEBPACK_IMPORTED_MODULE_4__.cancelSelect)();}});});}return current;}// === State Persistence ===
const snapshotState=()=>({recordedSteps:recordedSteps.slice(),functions:functionLibrary.slice(),suggestions:suggestions.serialize(),history:history.serialize(),activeSessionId,isPaused,isRecording,uiWindowId,hasRecorded:!!globalThis.hasRecorded,// Which windows/tabs belong to the recording; only meaningful until the
// browser restarts, so only restored from session storage
recorder:globalThis.recorder?globalThis.recorder.serialize():undefined,windowSession:windowSession.serialize()});// Session storage survives the background being unloaded when idle (Chrome's
// service worker, Firefox's event page) but is cleared on browser restart.
async function syncSessionState(){try{await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().storage.session.set({[STORAGE_KEY]:snapshotState()});}catch(e){// best-effort
}}// Local storage keeps the recording across browser restarts until it is
// cleared with the Clear button (or a new recording starts).
async function persistState(){try{await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().storage.local.set({[STORAGE_KEY]:snapshotState()});}catch(e){// best-effort
}await syncSessionState();}async function clearSavedState(){try{await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().storage.local.remove(STORAGE_KEY);}catch(e){// best-effort
}await syncSessionState();}/**
 * @returns the saved state (as stored, so possibly from an older version)
 * and whether it came from session storage (i.e. the browser has not
 * restarted since it was saved)
 */async function readSavedState(){try{const sessionResult=await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().storage.session.get(STORAGE_KEY);if(sessionResult[STORAGE_KEY]){return{saved:sessionResult[STORAGE_KEY],fromSession:true};}}catch(e){// fall through to local storage
}const localResult=await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().storage.local.get(STORAGE_KEY);const saved=localResult[STORAGE_KEY];if(saved)await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().storage.local.remove(STORAGE_KEY);return{saved,fromSession:false};}async function restoreState(){try{const{saved,fromSession}=await readSavedState();if(!saved||!Array.isArray(saved.recordedSteps))return;// Steps recorded while restore was in flight came after the saved ones
const recordedDuringRestore=recordedSteps.length>0;const migrated=(0,_common_function_model__WEBPACK_IMPORTED_MODULE_7__.migrateLegacyFunctions)(saved.recordedSteps,Array.isArray(saved.functions)?saved.functions:[]);recordedSteps.unshift(...migrated.items);functionLibrary.unshift(...migrated.functions);suggestions.restore(saved.suggestions);// The saved history does not know about lines recorded since
if(recordedDuringRestore)history.reset();else history.restore(saved.history);activeSessionId=saved.activeSessionId||null;isPaused=saved.isPaused||false;isRecording=saved.isRecording||false;uiWindowId=saved.uiWindowId||null;if(fromSession){// The background was unloaded mid-session: reattach to the recording
globalThis.hasRecorded=!!saved.hasRecorded;windowSession.restore(saved.windowSession);globalThis.recorder.restore(saved.recorder);}await syncSessionState();notifyUiUpdate('restore');}catch(e){// best-effort
}}// Restore any previously saved state on startup; message handlers wait on it
const stateRestored=restoreState();const notifyUiUpdate=reason=>{const event={tmsStudioEvent:'updated',reason};webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().runtime.sendMessage(event).catch(()=>{});};const record=(command,target,value,insertBeforeLastCommand,context)=>{if(isPaused)return;globalThis.hasRecorded=true;const payload={type:'record',payload:{command,target,value,insertBeforeLastCommand}};// Field context is studio-only; the socket payload keeps its existing shape
const sanitizedContext=sanitizeContext(context);const before=editState();recordedSteps.push(sanitizedContext?{...payload.payload,context:sanitizedContext}:payload.payload);history.record(`Record ${command}`,before,editState());suggestions.afterRecord(recordedSteps,functionLibrary);syncSessionState();notifyUiUpdate('record');if(getSocket()&&getSocket().readyState==='open'){getSocket().send(JSON.stringify(payload));}};const recordOpensWindow=windowHandleName=>{const payload={type:'recordOpensWindow',payload:{windowHandleName}};if(getSocket()&&getSocket().readyState==='open'){getSocket().send(JSON.stringify(payload));}};const hasRecorded=()=>!!globalThis.hasRecorded;globalThis.recorder=new _recorder__WEBPACK_IMPORTED_MODULE_2__["default"](windowSession,record,recordOpensWindow,hasRecorded);globalThis.recorder.waitUntilRestored(stateRestored);const attach=({sessionId,hasRecorded:hasRecordedFlag=false})=>{globalThis.hasRecorded=hasRecordedFlag;activeSessionId=sessionId;isRecording=true;isPaused=false;notifyUiUpdate('attach');return globalThis.recorder.attach(sessionId).finally(syncSessionState);};const detach=()=>{isRecording=false;isPaused=false;activeSessionId=null;notifyUiUpdate('detach');return globalThis.recorder.detach().finally(syncSessionState);};const normalizeUrl=rawUrl=>{if(!rawUrl||!rawUrl.trim())return'about:blank';const trimmed=rawUrl.trim();if(/^https?:\/\//i.test(trimmed)||/^about:/i.test(trimmed)){return trimmed;}return`https://${trimmed}`;};const clearSiteData=async rawUrl=>{if(!(webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().browsingData)||typeof (webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().browsingData).remove!=='function'){return{ok:false,error:'browsingData API is unavailable.'};}const normalizedUrl=normalizeUrl(rawUrl);let hostname;let origin;try{const parsed=new URL(normalizedUrl);origin=parsed.origin;hostname=parsed.hostname;}catch(error){return{ok:false,error:`Invalid URL for clearing site data: ${rawUrl}`};}try{const dataToRemove={cookies:true,indexedDB:true,localStorage:true};const hostnameCandidates=new Set();const addHostname=value=>{if(!value||value==='localhost')return;hostnameCandidates.add(value);};addHostname(hostname);if(hostname.startsWith('www.')){addHostname(hostname.slice(4));}else{addHostname(`www.${hostname}`);}const parts=hostname.split('.').filter(Boolean);if(parts.length>=2){addHostname(parts.slice(-2).join('.'));}const originCandidates=new Set([origin]);hostnameCandidates.forEach(host=>{originCandidates.add(`https://${host}`);originCandidates.add(`http://${host}`);});try{await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().browsingData.remove({since:0,hostnames:Array.from(hostnameCandidates)},dataToRemove);}catch(hostnamesError){// Chromium takes origins instead of hostnames; the polyfill's types
// only describe Firefox's options
const byOrigin={since:0,origins:Array.from(originCandidates)};await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().browsingData.remove(byOrigin,dataToRemove);}if(typeof (webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().browsingData).removeCache==='function'){await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().browsingData.removeCache({since:0});}else{await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().browsingData.remove({since:0},{cache:true});}return{ok:true};}catch(error){return{ok:false,error:errorMessage(error)};}};const waitForTabReady=tabId=>new Promise(resolve=>{let done=false;const timeout=setTimeout(()=>{if(done)return;done=true;webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().tabs.onUpdated.removeListener(listener);resolve();},5000);const listener=(updatedTabId,changeInfo)=>{if(updatedTabId!==tabId)return;if(changeInfo.status==='complete'){if(done)return;done=true;clearTimeout(timeout);webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().tabs.onUpdated.removeListener(listener);resolve();}};webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().tabs.onUpdated.addListener(listener);});const startRecording=async(url,sessionIdOverride,options={})=>{const sessionId=sessionIdOverride||`tms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;const startUrl=normalizeUrl(url);const startHostname=(()=>{try{return new URL(startUrl).hostname;}catch(e){return null;}})();if(options.clearSiteData===true){const preClearResult=await clearSiteData(startUrl);if(!preClearResult.ok){return preClearResult;}}const win=await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().windows.create({url:startUrl,type:'normal',focused:true,state:'maximized'});const tabs=await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().tabs.query({windowId:win.id,active:true});const tab=tabs[0];if(!tab||tab.id===undefined){return{ok:false,error:'No active tab found in new window.'};}const tabId=tab.id;await waitForTabReady(tabId);if(options.clearSiteData===true){const liveTab=await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().tabs.get(tabId);const finalUrl=liveTab&&liveTab.url?liveTab.url:startUrl;let finalHostname;try{finalHostname=new URL(finalUrl).hostname;}catch(e){finalHostname=null;}if(finalHostname&&finalHostname!==startHostname){const postClearResult=await clearSiteData(finalUrl);if(!postClearResult.ok){return postClearResult;}await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().tabs.reload(tabId,{bypassCache:true});await waitForTabReady(tabId);}}globalThis.hasRecorded=false;// Each recording starts fresh; functions are scoped to the current
// recording until the WebUI provides a project function library
resetRecording();// attachWithTab is a no-op while still attached, which would leave the new
// window unregistered and its lines ignored
if(globalThis.recorder.attached)await globalThis.recorder.detach();activeSessionId=sessionId;isRecording=true;isPaused=false;await globalThis.recorder.attachWithTab(sessionId,tab);record('open',[[startUrl]],'');return{ok:true,sessionId};};const pauseRecording=()=>{if(!isRecording){return{ok:false,error:'Cannot pause when recording is not active.'};}isPaused=true;persistState();notifyUiUpdate('pause');return{ok:true,isPaused};};const resumeRecording=()=>{if(!isRecording){return{ok:false,error:'Cannot resume when recording is not active.'};}isPaused=false;clearSavedState();notifyUiUpdate('resume');return{ok:true,isPaused};};const status=()=>({ok:true,isRecording,isPaused,sessionId:activeSessionId,count:recordedSteps.length});const steps=()=>({ok:true,steps:recordedSteps.slice(),functions:functionLibrary.slice(),suggestion:suggestions.suggestion,history:history.status()});/** The lines and library, as undo and redo see them. */const editState=()=>({items:recordedSteps.slice(),functions:functionLibrary.slice()});const setEditState=state=>{recordedSteps.length=0;recordedSteps.push(...state.items);functionLibrary.length=0;functionLibrary.push(...state.functions);};const resetRecording=()=>{recordedSteps.length=0;functionLibrary.length=0;suggestions.reset();history.reset();};// Clear can be undone, so only the lines go; the history stays
const clear=()=>{const before=editState();recordedSteps.length=0;functionLibrary.length=0;suggestions.reset();const changed=history.record('Clear',before,editState());if(changed)persistState();else clearSavedState();notifyUiUpdate('clear');return{ok:true};};const undoOrRedo=direction=>{const next=direction==='undo'?history.undo(editState()):history.redo(editState());if(!next){// Nothing to do, or the history was reset because it no longer matched
syncSessionState();notifyUiUpdate(direction);return{ok:false,error:`Nothing to ${direction}.`};}setEditState(next);suggestions.afterReplace(recordedSteps,functionLibrary);persistState();notifyUiUpdate(direction);return steps();};const CONTEXT_STRING_FIELDS=['fieldName','fieldType','autocomplete','label','step','groupKey','groupLabel','groupKind'];const CONTEXT_BOOLEAN_FIELDS=['isFillable','isButton','submitsForm'];/** Something received from another part of the extension, not yet checked. */const isObject=value=>!!value&&typeof value==='object';/**
 * Keeps only the known field-context properties recorded by the content
 * script (see content/form-context.ts).
 *
 * @param context the context received with a recorded line
 */function sanitizeContext(context){if(!isObject(context))return undefined;const sanitized={};CONTEXT_STRING_FIELDS.forEach(field=>{const value=context[field];if(typeof value==='string'&&value)sanitized[field]=value;});CONTEXT_BOOLEAN_FIELDS.forEach(field=>{const value=context[field];if(typeof value==='boolean')sanitized[field]=value;});return Object.keys(sanitized).length?sanitized:undefined;}const sanitizeStep=step=>{if(!isObject(step)||typeof step.command!=='string')return null;const sanitized={command:step.command,// Kept as received: the UI only sends back lines it got from here
target:step.target,value:step.value,insertBeforeLastCommand:step.insertBeforeLastCommand};const context=sanitizeContext(step.context);if(context)sanitized.context=context;return sanitized;};const sanitizeParameter=parameter=>{if(!isObject(parameter)||typeof parameter.name!=='string')return null;const sanitized={name:parameter.name};if(typeof parameter.type==='string'&&parameter.type)sanitized.type=parameter.type;return sanitized;};const sanitizeArguments=args=>{const sanitized={};if(!isObject(args))return sanitized;Object.keys(args).forEach(name=>{const value=args[name];if(typeof value==='string')sanitized[name]=value;});return sanitized;};const isPresent=value=>value!==null;/**
 * Normalizes a recording item: either a recorded line or a call to a
 * function in the library, { type: 'function', id, functionId, collapsed,
 * arguments }.
 *
 * @param item the item received from the UI
 * @returns the sanitized item, or null if it is invalid
 */const sanitizeItem=item=>{if(!(0,_common_function_model__WEBPACK_IMPORTED_MODULE_7__.isFunctionItem)(item))return sanitizeStep(item);if(typeof item.id!=='string'||typeof item.functionId!=='string')return null;return{type:'function',id:item.id,functionId:item.functionId,collapsed:!!item.collapsed,arguments:sanitizeArguments(item.arguments)};};/**
 * Normalizes a function definition: { id, name, description, parameters,
 * steps }, whose steps may call other functions.
 *
 * @param fn the definition received from the UI
 */const sanitizeFunction=fn=>{if(!isObject(fn)||typeof fn.id!=='string'||typeof fn.name!=='string')return null;return{id:fn.id,name:fn.name,description:typeof fn.description==='string'?fn.description:'',parameters:(Array.isArray(fn.parameters)?fn.parameters:[]).map(sanitizeParameter).filter(isPresent),steps:(Array.isArray(fn.steps)?fn.steps:[]).map(sanitizeItem).filter(isPresent)};};const replaceSteps=(nextSteps,nextFunctions,label='Edit')=>{if(!Array.isArray(nextSteps)){return{ok:false,error:'Steps payload must be an array.'};}// Older UIs send function groups that hold their own lines
const migrated=(0,_common_function_model__WEBPACK_IMPORTED_MODULE_7__.migrateLegacyFunctions)(nextSteps,Array.isArray(nextFunctions)?nextFunctions:functionLibrary);const library=migrated.functions.map(sanitizeFunction).filter(isPresent);const before=editState();functionLibrary.length=0;functionLibrary.push(...library);recordedSteps.length=0;migrated.items.forEach(item=>{const sanitized=sanitizeItem(item);if(sanitized)recordedSteps.push(sanitized);});history.record(label,before,editState());suggestions.afterReplace(recordedSteps,functionLibrary);persistState();notifyUiUpdate('replaceSteps');return steps();};const resolveSuggestion=(id,outcome)=>{if(suggestions.resolve(id,outcome)){syncSessionState();notifyUiUpdate('suggestion');}return{ok:true};};// === Form commits (TMD-11) ===
// Lets the commit's own click/Enter line arrive before the run is examined
const COMMIT_SETTLE_MS=300;const onFormCommit=(tabId,trigger,groupKey)=>{stateRestored.then(()=>{if(!isRecording||isPaused)return;if(!globalThis.recorder.doesTabBelongToRecording(tabId))return;setTimeout(()=>{if(!isRecording||isPaused)return;if(suggestions.afterCommit(recordedSteps,functionLibrary,{trigger,groupKey})){syncSessionState();notifyUiUpdate('suggestion');}},COMMIT_SETTLE_MS);});};// Registered synchronously so a navigation can wake the background
(0,_common_messages__WEBPACK_IMPORTED_MODULE_9__.addMessageListener)((rawMessage,sender)=>{const message=(0,_common_messages__WEBPACK_IMPORTED_MODULE_9__.asMessage)(rawMessage);if(!message||!message.formCommit||!sender||!sender.tab||sender.tab.id===undefined){return;}onFormCommit(sender.tab.id,message.trigger,typeof message.groupKey==='string'?message.groupKey:undefined);});// The frame the latest field was filled in. A form inside a frame (e.g. an
// HTML preview) navigates only that frame when submitted. Other frames, such
// as ads, are ignored.
let lastFillFrame=null;(0,_common_messages__WEBPACK_IMPORTED_MODULE_9__.addMessageListener)((rawMessage,sender)=>{const message=(0,_common_messages__WEBPACK_IMPORTED_MODULE_9__.asMessage)(rawMessage);if(!message||typeof message.command!=='string'||!sender||!sender.tab)return;if(message.context&&message.context.isFillable===true){lastFillFrame={tabId:sender.tab.id,frameId:sender.frameId};}});const onNavigation=details=>{if(details.transitionType==='reload')return;const isFillFrame=lastFillFrame&&lastFillFrame.tabId===details.tabId&&lastFillFrame.frameId===details.frameId;if(details.frameId!==0&&!isFillFrame)return;onFormCommit(details.tabId,'navigation');};if((webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().webNavigation)){webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().webNavigation.onCommitted.addListener(onNavigation);webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().webNavigation.onHistoryStateUpdated.addListener(onNavigation);}const openUiWindow=async()=>{if(uiWindowId){try{await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().windows.update(uiWindowId,{focused:true});return;}catch(e){uiWindowId=null;}}// Reuse the last size the studio page saved, so the window opens at a size
// that already fits instead of visibly resizing after it loads
let saved;try{const stored=(await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().storage.local.get(_common_ui_window__WEBPACK_IMPORTED_MODULE_8__.UI_WINDOW_SIZE_KEY))[_common_ui_window__WEBPACK_IMPORTED_MODULE_8__.UI_WINDOW_SIZE_KEY];if(isObject(stored))saved=stored;}catch(e){// fall back to the default size
}const win=await webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().windows.create({url:webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().runtime.getURL('ui.html'),type:'popup',...(0,_common_ui_window__WEBPACK_IMPORTED_MODULE_8__.windowSizeToOpen)(saved)});uiWindowId=win.id??null;syncSessionState();};if((webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().windows).onRemoved&&typeof (webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().windows).onRemoved.addListener==='function'){webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().windows.onRemoved.addListener(windowId=>{if(windowId===uiWindowId){uiWindowId=null;syncSessionState();}});}webextension_polyfill__WEBPACK_IMPORTED_MODULE_1___default().action.onClicked.addListener(()=>{openUiWindow();});const selectElement=async(sessionId,windowName)=>{let tab;const sessionTabs=windowSession.openedTabIds[sessionId]||{};Object.keys(sessionTabs).forEach(tabId=>{if(sessionTabs[Number(tabId)]===windowName){tab=tabId;}});if(!tab){throw new Error(`'${windowName}' does not exists in session '${sessionId}'`);}return await (0,_select__WEBPACK_IMPORTED_MODULE_4__.select)(parseInt(tab));};(0,_common_messages__WEBPACK_IMPORTED_MODULE_9__.addMessageListener)(rawMessage=>{const message=(0,_common_messages__WEBPACK_IMPORTED_MODULE_9__.asMessage)(rawMessage);if(!message||!message.tmsStudio)return;// The UI sends only the requests StudioRequest describes
return stateRestored.then(()=>handleStudioMessage(message));});const handleStudioMessage=message=>{switch(message.tmsStudio){case'start':return startRecording(message.url,message.sessionId,{clearSiteData:message.clearSiteData===true}).catch(err=>({ok:false,error:errorMessage(err)}));case'stop':return detach().then(()=>({ok:true})).catch(err=>({ok:false,error:errorMessage(err)}));case'pause':return Promise.resolve(pauseRecording());case'resume':return Promise.resolve(resumeRecording());case'status':return Promise.resolve(status());case'steps':return Promise.resolve(steps());case'clear':return Promise.resolve(clear());case'replaceSteps':return Promise.resolve(replaceSteps(message.steps,message.functions,typeof message.label==='string'&&message.label?message.label:undefined));case'undo':case'redo':return Promise.resolve(undoOrRedo(message.tmsStudio));case'resolveSuggestion':return Promise.resolve(resolveSuggestion(message.id,message.outcome));case'clearSiteData':return clearSiteData(message.url);}};const api={start:startRecording,stop:()=>detach().then(()=>({ok:true})),pause:pauseRecording,resume:resumeRecording,status,steps,clear,clearSiteData,replaceSteps,undo:()=>undoOrRedo('undo'),redo:()=>undoOrRedo('redo'),resolveSuggestion};globalThis.tmsApi=api;
})();

/******/ 	return __webpack_exports__;
/******/ })()
;
});
//# sourceMappingURL=background.js.map