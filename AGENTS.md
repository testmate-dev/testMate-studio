# AGENTS.md - Development Guide for TestMate Studio

## Top Priority: Never Commit

- **Never commit, push or open pull requests.** The maintainer does all of that themselves.
- Don't offer to commit either. At the end of a task, leave the changes uncommitted and list what changed and on which branch.
- Creating a branch to work on is fine.
- The only exception: when the maintainer explicitly tells you to commit, push or open a pull request, do exactly that. Otherwise follow these rules to the letter.

## Build Commands

The repo holds a single package, the browser extension in `packages/tms-studio`
(webpack). Its build output goes to `packages/tms-studio/build/`.

```bash
yarn workspace tms-studio build   # or: cd packages/tms-studio && yarn build
yarn start                        # watch mode (webpack -w)
```

## Type Checking

The extension is written in TypeScript (strict). Babel strips the types when
webpack and Jest run, so neither of them reports type errors: run the type
check separately.

```bash
yarn workspace tms-studio typecheck   # vue-tsc: checks .ts and .vue files
```

- Vue components use `<script lang="ts">` with `defineComponent`, and type
  Object, Array and Function props with `PropType`.
- Shared types live in `src/common/types.ts` (recordings and functions),
  `src/common/messages.ts` (extension messages) and `src/ui/types.ts` (UI state).
- Avoid `any`. Where a cast is needed, add a comment saying why it holds.

## Test Commands

```bash
# Run all tests
yarn jest packages/tms-studio --no-coverage

# Run a single test file
yarn jest packages/tms-studio/__tests__/common/selector-stability.spec.ts --no-coverage

# Update snapshots
yarn jest -u
```

## Performance Checks

Every new feature needs a performance check in **both Firefox and
Chromium/Chrome** before it's reported as done. Passing tests isn't enough:
the content scripts run on every page the user records, and heavy pages such
as Penpot will warn about a slow extension.

- Measure before and after the change (against `master`), in both browsers.
  Headless Firefox through geckodriver and headless Chromium through
  chromedriver both work.
- Use a large page, not a toy one: tens of thousands of elements, deep
  nesting and hashed class names, like Penpot.
- Measure what the user feels: recorded clicks (typical and worst), typing,
  hovers, scrolling and DOM changes. Synthetic events are only recorded when
  the bundle is built with `NODE_ENV=test`.
- For background or UI features, time the work per action (for example one
  recorded step or one edit) at realistic and large recording sizes.
- Report the numbers for both browsers in a table. Call out any regression,
  even a small one, and say if a target wasn't met.

## Reading diffs

`git diff` output here gets huge: `packages/tms-studio/build/` is committed bundle
output, and large deletions are common. Run `git diff --stat` first, then diff only
the paths you need, leaving out the bundle:
`git diff -- . ':!packages/tms-studio/build'`. If a diff is still large, write it to
a scratch file and grep it instead of printing it.

## Code Style Guidelines

Note: This project does not currently use ESLint or Prettier. Code style follows the conventions below.

### File Headers
The project is licensed under Apache 2.0 (`LICENSE`, `NOTICE`). Every source
file needs a licence header, and a file that already has one keeps it as is.

- **New files written by testMate** get the testMate header (use `/* */` in CSS
  and `<!-- -->` in `.vue` and `.html` files):
```javascript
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
```
- **Files taken from Selenium IDE** keep their original header (usually the
  Software Freedom Conservancy one), followed by a note saying where they came
  from. A file copied unchanged says "Copied from Selenium IDE ...". When you
  change one, turn its note into the "Derived from" form:
```javascript
// Derived from Selenium IDE (https://github.com/SeleniumHQ/selenium-ide),
// packages/side-recorder/src/content/record-handlers.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.
```
- Never remove or edit an existing copyright or licence header.
- Write "testMate" in notices, not "testmate.dev".

### JSDoc Comments
Use JSDoc for all public APIs.

### Browser Extension (tms-studio)
- Use `webextension-polyfill` for cross-browser compatibility

## Common Tasks

### Running the extension
```bash
cd packages/tms-studio && yarn build
# Load packages/tms-studio/build/ as an unpacked extension in the browser
```