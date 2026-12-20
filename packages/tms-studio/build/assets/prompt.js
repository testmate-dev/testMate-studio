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
/******/ 	"use strict";
/******/ 	// The require scope
/******/ 	var __webpack_require__ = {};
/******/ 	
/************************************************************************/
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
/*!***************************!*\
  !*** ./content/prompt.ts ***!
  \***************************/
__webpack_require__.r(__webpack_exports__);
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
// packages/side-recorder/src/content/prompt.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.
// Runs in the page itself (see prompt-injector.ts), so it can wrap the page's
// prompt, confirm and alert and report what they were asked and answered.
/** A reply from the content script to a message posted by this script. *//** What this script adds to the page's window. */const page=window;// Filled in below
page.__side={};page.__originalPrompt=page.prompt;page.__originalConfirmation=page.confirm;page.__originalAlert=page.alert;page.__side.id=0;page.__side.promises={};page.__side.postMessage=async(target,message)=>{page.__side.id++;const p=new Promise((res,rej)=>{page.__side.promises[page.__side.id]={res,rej};});target.postMessage({...message,direction:'from-page-script',id:page.__side.id},'*');return p;};page.addEventListener('message',event=>{if(event.source==page&&event.data&&event.data.direction=='from-content-script'&&event.data.id){const pending=page.__side.promises[event.data.id];if(event.data.error){pending.rej(new Error(event.data.message));}else{pending.res(event.data.result);}// potential memory leak so using delete
delete page.__side.promises[event.data.id];}});page.__side.handler=event=>{if(event.source==page&&event.data&&event.data.direction=='from-content-script'){if(event.data.attach){attach();}else if(event.data.detach){page.prompt=page.__originalPrompt;page.confirm=page.__originalConfirmation;page.alert=page.__originalAlert;return;}}};function attach(){page.__side.attach();removeRecorderTracingAttribute();}function autHasRecorderTracingAttribute(){return page.document.querySelector('[data-side-attach-once-loaded]');}function removeRecorderTracingAttribute(){if(autHasRecorderTracingAttribute())page.document.body.removeAttribute('data-side-attach-once-loaded');}if(page==page.top){page.addEventListener('message',page.__side.handler);}page.__side.getFrameLocation=()=>{let frameLocation='';let currentWindow=page;let currentParentWindow;while(currentWindow!==page.top){currentParentWindow=currentWindow.parent;for(let idx=0;idx<currentParentWindow.frames.length;idx++)if(currentParentWindow.frames[idx]===currentWindow){frameLocation=':'+idx+frameLocation;currentWindow=currentParentWindow;break;}}frameLocation='root'+frameLocation;return frameLocation;};page.__side.setWindowHandle=async(handle,sessionId)=>{await page.__side.postMessage(page,{direction:'from-page-script',action:'set-handle',args:{handle,sessionId}});};page.__side.setActiveContext=async sessionId=>{let frameLocation=page.__side.getFrameLocation();await page.__side.postMessage(page,{direction:'from-page-script',action:'set-frame',args:{sessionId,frameLocation}});};page.__side.highlight=async element=>{element.setAttribute('data-side-highlight','');await page.__side.postMessage(page,{action:'find',query:'*[data-side-highlight]'});element.removeAttribute('data-side-highlight');};/** Tells the top window what a dialog asked and what the user answered. */const reportDialog=(recordedType,recordedMessage,recordedResult)=>{let frameLocation=page.__side.getFrameLocation();page.top?.postMessage({direction:'from-page-script',recordedType,recordedMessage,recordedResult,frameLocation:frameLocation},'*');};page.__side.attach=()=>{page.prompt=function(text,defaultText){let result=page.__originalPrompt(text,defaultText);reportDialog('prompt',text,result);return result;};page.confirm=function(text){let result=page.__originalConfirmation(text);reportDialog('confirm',text,result);return result;};page.alert=function(text){let result=page.__originalAlert(text);reportDialog('alert',text,result);return result;};};if(autHasRecorderTracingAttribute())attach();
/******/ 	return __webpack_exports__;
/******/ })()
;
});
//# sourceMappingURL=prompt.js.map