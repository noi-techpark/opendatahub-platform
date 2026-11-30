import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test'
import { signInAs, signInAtKeycloak, withLanguages } from './support.ts'

// The mail catcher of the local ecosystem, where the realm's mail goes, and the realm's admin
// API, used only to put a persona back when a test fails half way.
const mailUrl = process.env.MAIL_URL ?? 'http://mail.localhost:8800'
const keycloakUrl =
  process.env.KEYCLOAK_URL ?? 'http://auth.localhost:8800/auth'

async function adminToken(request: APIRequestContext) {
  const response = await request.post(
    `${keycloakUrl}/realms/master/protocol/openid-connect/token`,
    {
      form: {
        grant_type: 'password',
        client_id: 'admin-cli',
        username: 'admin',
        password: 'admin',
      },
    },
  )
  return ((await response.json()) as { access_token: string }).access_token
}

async function userId(request: APIRequestContext, username: string) {
  const token = await adminToken(request)
  const response = await request.get(
    `${keycloakUrl}/admin/realms/noi/users?exact=true&username=${username}`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  return ((await response.json()) as { id: string }[])[0]!.id
}

async function restore(
  request: APIRequestContext,
  username: string,
  user: Record<string, unknown>,
  password?: string,
) {
  const token = await adminToken(request)
  const id = await userId(request, username)
  const headers = { Authorization: `Bearer ${token}` }
  await request.put(`${keycloakUrl}/admin/realms/noi/users/${id}`, {
    headers,
    data: user,
  })
  if (password) {
    await request.put(
      `${keycloakUrl}/admin/realms/noi/users/${id}/reset-password`,
      { headers, data: { type: 'password', value: password } },
    )
  }
}

/** The link of the newest mail to the address; the catcher keeps every mail until it is cleared. */
async function verificationLink(request: APIRequestContext, address: string) {
  let link = ''
  await expect
    .poll(
      async () => {
        const found = await request.get(
          `${mailUrl}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
        )
        const messages = (
          (await found.json()) as { messages: { ID: string }[] }
        ).messages
        if (messages.length === 0) return ''
        const mail = await request.get(
          `${mailUrl}/api/v1/message/${messages[0]!.ID}`,
        )
        const text = ((await mail.json()) as { Text: string }).Text
        link = text.match(/https?:\/\/\S+action-token\S+/)?.[0] ?? ''
        return link
      },
      { message: `a verification mail for ${address}` },
    )
    .not.toBe('')
  return link
}

/** Follows the mail's link the way a person does: a confirmation page, then the account is updated. */
async function followVerification(page: Page, link: string) {
  await page.goto(link)
  await page.getByRole('link', { name: /click here to proceed/i }).click()
  await expect(
    page.getByText('Your account has been updated.').first(),
  ).toBeVisible()
}

test.describe('changing the account from the profile', () => {
  withLanguages(test, ['bob', 'pipeline-viewer', 'pipeline-operator'])

  test('changes the name, which the account menu shows at once', async ({
    page,
    request,
  }) => {
    await signInAs(page, 'pipeline-viewer', '/profile')
    const main = page.getByRole('main')
    const first = main.getByLabel('First name')
    await expect(first).toHaveValue('Vera')
    try {
      await first.fill('Veronica')
      await main.getByRole('button', { name: 'Save name' }).click()
      await expect(main.getByText('Your name was saved.')).toBeVisible()
      await expect(
        page.getByRole('button', { name: 'Account: Veronica Viewer' }),
      ).toBeVisible()
      await page.reload()
      await expect(main.getByLabel('First name')).toHaveValue('Veronica')
    } finally {
      await restore(request, 'pipeline-viewer', { firstName: 'Vera' })
    }
  })

  test('changes the password, which the old one no longer opens', async ({
    page,
    request,
  }) => {
    await signInAs(page, 'bob', '/profile')
    const section = page.getByRole('region', { name: 'Password' })
    const fill = async (current: string, next: string, again = next) => {
      await section.getByLabel('Current password').fill(current)
      await section.getByLabel('New password', { exact: true }).fill(next)
      await section.getByLabel('Confirm new password').fill(again)
      await section.getByRole('button', { name: 'Change password' }).click()
    }
    try {
      await fill('not-bobs-password', 'bob-changed')
      await expect(
        section.getByText('That is not your current password.'),
      ).toBeVisible()
      await fill('bob', 'bob-changed', 'bob-other')
      await expect(
        section.getByText('The two new passwords are not the same.'),
      ).toBeVisible()

      await fill('bob', 'bob-changed')
      await expect(
        section.getByText('Your password was changed.'),
      ).toBeVisible()

      await page.getByRole('button', { name: /^Account:/ }).click()
      await page.getByRole('menuitem', { name: 'Sign out' }).click()
      await page.goto('/profile')
      await page
        .getByRole('main')
        .getByRole('button', { name: 'Sign in' })
        .click()
      await signInAtKeycloak(page, 'bob')
      await expect(
        page.getByText('Invalid username or password.'),
      ).toBeVisible()
      await page.getByLabel('Password', { exact: true }).fill('bob-changed')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(
        page.getByRole('heading', { level: 1, name: 'Profile' }),
      ).toBeVisible()
    } finally {
      await restore(request, 'bob', {}, 'bob')
    }
  })

  test('changes the email address, which counts once the mailed link is followed', async ({
    page,
    request,
  }) => {
    await signInAs(page, 'pipeline-operator', '/profile')
    const section = page.getByRole('region', { name: 'Email address' })
    const current = section.getByTestId('current-email')
    await expect(current).toHaveText('pipeline-operator@example.com')
    await expect(section.getByText('Verified', { exact: true })).toBeVisible()
    const address = 'otto-new@example.com'
    try {
      await section.getByLabel('New email address').fill(address)
      await section.getByLabel('Current password').fill('wrong')
      await section
        .getByRole('button', { name: 'Change email address' })
        .click()
      await expect(
        section.getByText('That is not your current password.'),
      ).toBeVisible()
      await expect(current).toHaveText('pipeline-operator@example.com')

      await section.getByLabel('Current password').fill('pipeline-operator')
      await section
        .getByRole('button', { name: 'Change email address' })
        .click()
      await expect(
        section.getByText(`Check the inbox of ${address}`),
      ).toBeVisible()
      await expect(current).toHaveText(address)
      await expect(
        section.getByText('Not verified', { exact: true }),
      ).toBeVisible()

      const link = await verificationLink(request, address)
      const other = await page.context().newPage()
      await followVerification(other, link)
      await other.close()
    } finally {
      await restore(request, 'pipeline-operator', {
        email: 'pipeline-operator@example.com',
        emailVerified: true,
      })
    }
  })
})
