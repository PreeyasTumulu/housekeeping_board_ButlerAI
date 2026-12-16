import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ request }) => {
  expect((await request.post('/api/demo/reset')).status()).toBe(204)
})

const scan = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  return violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`)
}

test('board, room sheet and review inbox have no axe violations', async ({ page, request }) => {
  await request.post('/api/guest-requests', { data: { room_number: '101', text: 'the thing in the bathroom??' } })
  await page.goto('/')
  await expect(page.getByRole('button', { name: /^103\b/ })).toBeVisible()
  expect(await scan(page)).toEqual([])

  await page.getByRole('button', { name: /^103\b/ }).click()
  await expect(page.getByRole('dialog', { name: 'Room 103' })).toBeVisible()
  expect(await scan(page)).toEqual([])
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: /Needs review/ }).click()
  await expect(page.getByRole('dialog', { name: 'Needs review' })).toBeVisible()
  expect(await scan(page)).toEqual([])
})

test('guest page has no axe violations', async ({ page }) => {
  await page.goto('/guest')
  await expect(page.getByLabel('Your room')).toBeVisible()
  expect(await scan(page)).toEqual([])
})
