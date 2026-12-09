import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const layoutSource = readFileSync(
  new URL('../web/components/Layout.tsx', import.meta.url),
  'utf8',
)
const logoSource = readFileSync(
  new URL('../web/components/Logo.tsx', import.meta.url),
  'utf8',
)

test('header shows the HIKLINK.CV logo and the language switch on one line', () => {
  expect(layoutSource).toContain(
    'className="flex flex-row items-center gap-2 no-underline"',
  )
  expect(layoutSource).toContain('className="flex items-center gap-2"')
  expect(layoutSource).toContain('<Logo />')
  expect(layoutSource).not.toContain('/logo.png')
  expect(layoutSource).not.toContain('github.com/oustn/cloudflare-drop')
})

test('logo renders the heart-link mark and the HIKLINK.CV wordmark', () => {
  expect(logoSource).toContain('aria-label="HIKLINK.CV"')
  expect(logoSource).toContain('HIK')
  expect(logoSource).toContain('LINK')
  expect(logoSource).toContain('.CV')
  expect(logoSource).toContain("const BRAND_RED = '#dd2026'")
})
