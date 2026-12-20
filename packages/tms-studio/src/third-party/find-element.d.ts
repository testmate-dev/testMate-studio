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

// Types for find-element.js, Selenium's generated element finder.

/**
 * Finds the first element a locator matches, e.g. `{ xpath: '//a' }` or
 * `{ css: 'a.link' }`. Throws for an unknown strategy or invalid locator.
 *
 * @param locator one strategy name mapped to its locator string
 * @param root the document or element to search in
 */
declare function findElement(
  locator: Record<string, string>,
  root?: Document | Element
): Element | null

export = findElement
