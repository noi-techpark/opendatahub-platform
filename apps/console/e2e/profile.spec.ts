import { expect, test, type APIRequestContext } from '@playwright/test'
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

/** The text of the newest mail to the address whose body holds the marker; the catcher keeps every mail. */
async function mailText(
  request: APIRequestContext,
  address: string,
  marker: string,
) {
  let text = ''
  await expect
    .poll(
      async () => {
        const found = await request.get(
          `${mailUrl}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
        )
        const messages = (
          (await found.json()) as { messages: { ID: string }[] }
        ).messages
        for (const message of messages) {
          const mail = await request.get(
            `${mailUrl}/api/v1/message/${message.ID}`,
          )
          const body = ((await mail.json()) as { Text: string }).Text
          if (body.includes(marker)) {
            text = body
            return true
          }
        }
        return false
      },
      { message: `a mail to ${address} saying "${marker}"` },
    )
    .toBe(true)
  return text
}

/** The link the confirmation mail to the address carries. */
async function confirmationLink(request: APIRequestContext, address: string) {
  const text = await mailText(request, address, 'confirm-email?token=')
  return text.match(/https?:\/\/\S+confirm-email\?token=\S+/)![0]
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
        section.getByText(
          'Your password was changed. Your other sign-ins were ended.',
        ),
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

  test('changes the email address only once the mailed link is followed, and tells the old address', async ({
    page,
    request,
  }) => {
    await signInAs(page, 'pipeline-operator', '/profile')
    const section = page.getByRole('region', { name: 'Email address' })
    const current = section.getByTestId('current-email')
    const old = 'pipeline-operator@example.com'
    await expect(current).toHaveText(old)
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
      await expect(current).toHaveText(old)

      await section.getByLabel('Current password').fill('pipeline-operator')
      await section
        .getByRole('button', { name: 'Change email address' })
        .click()
      await expect(
        section.getByText(`We sent a link to ${address}.`),
      ).toBeVisible()
      await expect(current).toHaveText(old)

      await page.goto(await confirmationLink(request, address))
      await expect(
        page.getByText(`Your email address is now ${address}, and verified.`),
      ).toBeVisible()
      await expect(page).toHaveURL(/\/profile\/confirm-email$/)
      await page.getByRole('link', { name: 'Back to your profile' }).click()
      await expect(current).toHaveText(address)
      await expect(section.getByText('Verified', { exact: true })).toBeVisible()
      await mailText(request, old, address)
    } finally {
      await restore(request, 'pipeline-operator', {
        email: old,
        emailVerified: true,
      })
    }
  })
})
