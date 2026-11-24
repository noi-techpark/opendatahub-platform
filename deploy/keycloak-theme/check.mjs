// Browser check of the login theme against the running local ecosystem (`make up`).
// Takes screenshots of the login, register and forgot-password pages and signs in as a local
// user and through the "NOI Techpark" identity provider.
//
//   PLAYWRIGHT_MODULE=/path/to/node_modules/@playwright/test/index.mjs \
//     SHOTS=/tmp/theme node deploy/keycloak-theme/check.mjs
//
// The platform has no Playwright dependency of its own yet; point PLAYWRIGHT_MODULE at any install.
import { mkdirSync } from 'node:fs'

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ?? '@playwright/test'
)

const shots = process.env.SHOTS ?? 'theme-shots'
const authUrl =
  'http://auth.localhost:8800/auth/realms/noi/protocol/openid-connect/auth' +
  '?client_id=opendatahub-console&redirect_uri=http%3A%2F%2Fconsole.localhost%3A8800%2F' +
  '&response_type=code&scope=openid' +
  '&code_challenge=abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs&code_challenge_method=S256'
const landing = /^http:\/\/console\.localhost:8800\/(\?|$)/

mkdirSync(shots, { recursive: true })
const browser = await chromium.launch()

async function newPage(width, height = 900) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'en',
  })
  const page = await context.newPage()
  await page.goto(authUrl)
  return page
}

async function shoot(page, name) {
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
}

async function landsOnConsole(page, label) {
  await page.waitForURL(landing, { timeout: 15000 })
  console.log(`ok: ${label} -> ${page.url()}`)
}

const desktop = await newPage(1280)
await shoot(desktop, 'login-1280')
await desktop.getByLabel('Username or email').fill('nobody')
await desktop.getByLabel('Password', { exact: true }).fill('wrong')
await desktop.getByRole('button', { name: 'Sign in' }).click()
await desktop.getByRole('alert').waitFor()
await shoot(desktop, 'login-error-1280')

await desktop.getByRole('link', { name: 'Forgot password?' }).click()
await desktop.getByRole('heading', { name: 'Forgot your password?' }).waitFor()
await shoot(desktop, 'forgot-password-1280')
await desktop.getByRole('link', { name: 'Back to sign in' }).click()

await desktop.getByRole('link', { name: 'Register' }).click()
await desktop.getByRole('heading', { name: 'Create your account' }).waitFor()
await shoot(desktop, 'register-1280')
await desktop.getByRole('button', { name: 'Create account' }).click()
await shoot(desktop, 'register-errors-1280')

const mobile = await newPage(390, 800)
await shoot(mobile, 'login-390')
await mobile.getByRole('link', { name: 'Register' }).click()
await mobile.getByRole('heading', { name: 'Create your account' }).waitFor()
await shoot(mobile, 'register-390')

const local = await newPage(1280)
await local.getByLabel('Username or email').fill('editor')
await local.getByLabel('Password', { exact: true }).fill('editor')
await local.getByRole('button', { name: 'Sign in' }).click()
await landsOnConsole(local, 'editor')

const brokered = await newPage(1280)
await brokered.getByRole('link', { name: 'NOI Techpark' }).click()
await brokered.waitForURL(/realms\/idp-dev/)
await brokered.locator('#username').fill('noi.user')
await brokered.locator('#password').fill('noi.user')
await brokered.locator('#kc-login').click()
const review = brokered.getByRole('heading', {
  name: 'Update your account information',
})
if (await review.isVisible({ timeout: 5000 }).catch(() => false)) {
  await shoot(brokered, 'first-broker-login-1280')
  await brokered.getByRole('button', { name: 'Submit' }).click()
}
await landsOnConsole(brokered, 'noi.user through NOI Techpark')

await browser.close()
