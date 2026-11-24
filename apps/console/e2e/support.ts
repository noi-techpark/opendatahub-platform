import type { Page } from '@playwright/test'

/** Personas of the local realm have the password of their username. */
export async function signInAtKeycloak(page: Page, persona: string) {
  await page.getByLabel('Username or email').fill(persona)
  await page.getByLabel('Password', { exact: true }).fill(persona)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

export async function signInAs(page: Page, persona: string, path = '/') {
  await page.goto(path)
  await signInAtKeycloak(page, persona)
}
