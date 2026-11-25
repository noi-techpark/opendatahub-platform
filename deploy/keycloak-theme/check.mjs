// Browser check of the login theme against the running local ecosystem (`make up`).
// Takes screenshots of the login, register and forgot-password pages, follows "Back to home" from
// them to the discovery and console apps (which must not send the person straight back to the
// login), and signs in as a local user and through the "NOI Techpark" identity provider.
//
//   PLAYWRIGHT_MODULE=/path/to/node_modules/@playwright/test/index.mjs \
//     SHOTS=/tmp/theme node deploy/keycloak-theme/check.mjs
//
// CONSOLE_DIST=<dir of a built console> serves that build at console.localhost:8800 for the run,
// for a console whose image has not been rebuilt yet.
//
// The platform has no Playwright dependency of its own yet; point PLAYWRIGHT_MODULE at any install.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'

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
// A page the harness serves has no address space, which Chromium's local network checks refuse to
// let reach the Keycloak on localhost.
const browser = await chromium.launch({
  args: ['--disable-features=LocalNetworkAccessChecks'],
})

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

// Playwright turns the back-forward cache off; the Back button must work with it on too, where
// Chromium admits the callback page to it (it does not always, so this may run as the first case).
const cached = await chromium.launch({
  args: ['--disable-features=LocalNetworkAccessChecks'],
  ignoreDefaultArgs: ['--disable-back-forward-cache'],
})

const apps = [
  {
    name: 'discovery',
    origin: 'http://discovery.localhost:8800',
    openLogin: async (page) => {
      const logIn = page.getByRole('button', { name: 'Log in' }).first()
      if (!(await logIn.isVisible())) {
        await page.getByRole('button', { name: /menu/i }).first().click()
      }
      await logIn.click()
    },
    anonymous: (page) =>
      page
        .getByRole('button', { name: 'Log in' })
        .or(page.getByRole('button', { name: /menu/i }))
        .first(),
  },
  {
    name: 'console',
    origin: 'http://console.localhost:8800',
    openLogin: async () => {},
    anonymous: (page) => page.getByRole('button', { name: 'Sign in' }),
  },
]

const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
}

// The build alone has no widgets, which the image adds with assets of its own, so a path the
// build lacks is left to the server.
async function serveBuild(context, origin, dist) {
  await context.route(`${origin}/**`, async (route) => {
    const { pathname } = new URL(route.request().url())
    const asset = join(dist, pathname)
    const isAsset = pathname.startsWith('/assets/')
    if (isAsset && !existsSync(asset)) return route.continue()
    if (!isAsset && pathname !== '/' && !pathname.startsWith('/auth/')) {
      return route.continue()
    }
    await route.fulfill({
      body: readFileSync(isAsset ? asset : join(dist, 'index.html')),
      contentType: isAsset
        ? (mime[extname(asset)] ?? 'text/plain')
        : 'text/html',
    })
  })
}

async function enterLogin(page, app) {
  if (app.name === 'console' && process.env.CONSOLE_DIST) {
    await serveBuild(page.context(), app.origin, process.env.CONSOLE_DIST)
  }
  await page.goto(`${app.origin}/`)
  await app.openLogin(page)
  await page.waitForURL(/realms\/noi\/protocol\/openid-connect\/auth/, {
    timeout: 20000,
  })
  await page.getByRole('heading', { name: 'Sign in to your account' }).waitFor()
}

async function loginOf(app, width, height = 800, engine = browser) {
  const context = await engine.newContext({
    viewport: { width, height },
    locale: 'en',
  })
  const page = await context.newPage()
  await enterLogin(page, app)
  return page
}

async function backHome(page, app, label) {
  const link = page.getByRole('link', { name: 'Back to home' })
  const href = await link.getAttribute('href')
  if (href !== `${app.origin}/`)
    throw new Error(`${label}: back link is ${href}`)
  const logo = await page
    .getByRole('link', { name: 'Open Data Hub' })
    .getAttribute('href')
  if (logo !== href) throw new Error(`${label}: logo links to ${logo}`)
  const visited = []
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) visited.push(frame.url())
  })
  await link.click()
  await page.waitForURL(new RegExp(`^${app.origin}/`), { timeout: 15000 })
  await page.waitForTimeout(2500)
  if (!page.url().startsWith(app.origin)) {
    throw new Error(`${label}: bounced back to ${page.url()}`)
  }
  if (visited.some((url) => url.includes('/realms/'))) {
    throw new Error(
      `${label}: went through Keycloak again: ${visited.join(' ')}`,
    )
  }
  await app.anonymous(page).waitFor({ state: 'attached', timeout: 5000 })
  console.log(`ok: ${label} -> ${page.url()}`)
}

for (const app of apps) {
  for (const width of [1280, 375]) {
    const page = await loginOf(app, width)
    if (app.name === 'console') {
      await shoot(page, `login-${width}`)
      await page.getByRole('link', { name: 'Forgot password?' }).click()
      await page
        .getByRole('heading', { name: 'Forgot your password?' })
        .waitFor()
      await shoot(page, `forgot-password-${width}`)
      await page.getByRole('link', { name: 'Back to sign in' }).click()
      await page.getByRole('link', { name: 'Register' }).click()
      await page.getByRole('heading', { name: 'Create your account' }).waitFor()
      await shoot(page, `register-${width}`)
    }
    await backHome(page, app, `${app.name} ${width} from register or login`)
  }
  for (const [label, engine] of [
    ['', browser],
    [' with the back-forward cache', cached],
  ]) {
    const back = await engine
      .newContext({ viewport: { width: 1280, height: 800 }, locale: 'en' })
      .then((context) => context.newPage())
    const callbacks = []
    back.on('framenavigated', (frame) => {
      if (frame.url().includes('/auth/callback?')) callbacks.push(frame.url())
    })
    await enterLogin(back, app)
    await back.goBack()
    // Chromium skips history entries the person never touched, which every redirect of the
    // console's sign-in is; the same visit is then made to the callback address it recorded.
    if (back.url() === 'about:blank' && callbacks.length > 0) {
      await back.goto(callbacks[0])
    }
    await back.waitForTimeout(4000)
    if (!back.url().startsWith(app.origin)) {
      throw new Error(`${app.name} Back button${label}: ended on ${back.url()}`)
    }
    if (await back.getByText('Sign-in failed').count()) {
      throw new Error(
        `${app.name} Back button${label}: shows a sign-in failure`,
      )
    }
    await app.anonymous(back).waitFor({ state: 'attached', timeout: 5000 })
    await back.reload()
    await back.waitForTimeout(2500)
    if (!back.url().startsWith(app.origin)) {
      throw new Error(`${app.name} reload${label}: ended on ${back.url()}`)
    }
    await app.anonymous(back).waitFor({ state: 'attached', timeout: 5000 })
    console.log(
      `ok: ${app.name} Back button and reload${label} -> ${back.url()}`,
    )
  }
  const forgot = await loginOf(app, 1280)
  await forgot.getByRole('link', { name: 'Forgot password?' }).click()
  await forgot.getByRole('heading', { name: 'Forgot your password?' }).waitFor()
  await backHome(forgot, app, `${app.name} from forgot password`)
  const login = await loginOf(app, 1280)
  await backHome(login, app, `${app.name} from login`)
}

await cached.close()
await browser.close()
