import { expect, test } from '@playwright/test'

test.beforeEach(async ({ request }) => {
  expect((await request.post('/api/demo/reset')).status()).toBe(204)
})

test('phone: check out → assign cleaner → mark cleaned', async ({ page }) => {
  await page.goto('/')
  const tab = (name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) })
  const card = (n: string) => page.getByRole('button', { name: new RegExp(`^${n}\\b`) })
  const sheet = page.getByRole('dialog', { name: 'Room 101' })

  // Seed: 101 is occupied.
  await tab('Occupied').click()
  await card('101').click()
  await expect(sheet.getByText('Occupied')).toBeVisible()
  await sheet.getByRole('button', { name: 'Check out' }).click()
  await expect(sheet).toBeHidden()

  // Now dirty, with no cleaner yet.
  await tab('Dirty').click()
  await expect(card('101')).toContainText('Unassigned')
  await card('101').click()
  await sheet.getByRole('button', { name: 'Ravi' }).click()
  await expect(sheet.getByRole('button', { name: 'Ravi' })).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(card('101')).toContainText('Ravi')

  await card('101').click()
  await sheet.getByRole('button', { name: 'Mark cleaned' }).click()
  await expect(sheet).toBeHidden()

  // Ready on the board, and on the server.
  await tab('Ready').click()
  await expect(card('101')).toContainText('Ready')
  const room = await (await page.request.get('/api/rooms/101')).json()
  expect(room.status).toBe('ready')
  expect(room.tasks).toHaveLength(0)
})
