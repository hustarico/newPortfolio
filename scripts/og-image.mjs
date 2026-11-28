#!/usr/bin/env node
/**
 * Renders scripts/og-image.html to public/og-image.png at exactly 1200x630.
 *
 * Uses a locally installed Chrome/Chromium (no extra npm dependencies).
 * Override the browser binary with CHROME_PATH=/path/to/chrome if needed.
 *
 *   pnpm og:generate
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
const source = join(__dirname, 'og-image.html')
const output = join(root, 'public', 'og-image.png')
const WIDTH = 1200
const HEIGHT = 630

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH

  const names = [
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'chrome',
  ]
  for (const name of names) {
    const found = spawnSync('which', [name], { encoding: 'utf8' })
    if (found.status === 0 && found.stdout.trim()) return found.stdout.trim()
  }

  // Playwright's cached Chromium, if present.
  const cache = join(homedir(), '.cache', 'ms-playwright')
  if (existsSync(cache)) {
    for (const entry of readdirSync(cache)) {
      if (!entry.startsWith('chromium-')) continue
      for (const candidate of [
        join(cache, entry, 'chrome-linux64', 'chrome'),
        join(cache, entry, 'chrome-linux', 'chrome'),
      ]) {
        if (existsSync(candidate)) return candidate
      }
    }
  }
  return null
}

const chrome = findChrome()
if (!chrome) {
  console.error(
    'No Chrome/Chromium found. Install one or set CHROME_PATH, then re-run `pnpm og:generate`.',
  )
  process.exit(1)
}

const result = spawnSync(
  chrome,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--window-size=${WIDTH},${HEIGHT}`,
    '--virtual-time-budget=3000',
    `--screenshot=${output}`,
    `file://${source}`,
  ],
  { stdio: 'inherit' },
)

if (result.status !== 0) {
  console.error('Chrome exited with status', result.status)
  process.exit(result.status ?? 1)
}

if (!existsSync(output)) {
  console.error('Screenshot was not written to', output)
  process.exit(1)
}

const png = readFileSync(output)
const isPng = png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
if (!isPng) {
  console.error('Output is not a valid PNG.')
  process.exit(1)
}

const width = png.readUInt32BE(16)
const height = png.readUInt32BE(20)
if (width !== WIDTH || height !== HEIGHT) {
  console.error(`Expected ${WIDTH}x${HEIGHT}, got ${width}x${height}.`)
  process.exit(1)
}

const kb = (statSync(output).size / 1024).toFixed(1)
console.log(`✔ public/og-image.png — ${width}x${height}, ${kb} KB`)
