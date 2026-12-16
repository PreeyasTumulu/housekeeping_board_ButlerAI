import { expect, test } from '@playwright/test'

test.beforeEach(async ({ request }) => {
  expect((await request.post('/api/demo/reset')).status()).toBe(204)
})

test('phone: check out → assign cleaner → mark cleaned', async ({ page }) => {
  await page.goto('/')
  const tab = (name: string) => page.getByRole('button', { name: new RegExp(`^${name} \\d`) })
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

test('phone: a failed action shows its message above the open sheet', async ({ page }) => {
  await page.route('**/api/tasks/*', (route) =>
    route.fulfill({ status: 409, json: { error: { code: 'task_not_open', message: 'This task is already done.' } } }))
  await page.goto('/')
  await page.getByRole('button', { name: /^202\b/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Room 202' })
  await sheet.getByRole('button', { name: 'Ana' }).click()

  const toast = page.getByText('This task is already done.')
  await expect(toast).toBeVisible()
  // On top of the sheet, not hidden behind it.
  expect(await toast.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
  })).toBe(true)
  // The optimistic assignment was rolled back.
  await expect(sheet.getByRole('button', { name: 'Ana' })).toHaveAttribute('aria-pressed', 'false')
})

test('phone: the error stays on screen after its sheet is closed', async ({ page }) => {
  await page.route('**/api/tasks/*', (route) =>
    route.fulfill({ status: 409, json: { error: { code: 'task_not_open', message: 'This task is already done.' } } }))
  await page.goto('/')
  await page.getByRole('button', { name: /^202\b/ }).click()
  await page.getByRole('dialog', { name: 'Room 202' }).getByRole('button', { name: 'Ana' }).click()
  await expect(page.getByText('This task is already done.')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText('This task is already done.')).toBeVisible()
})

test('phone: a room reopened while its checkout is saving shows the cleaners', async ({ page }) => {
  // A slow server (e.g. a cold start): the checkout takes 1.5s.
  await page.route('**/api/rooms/101/checkout', async (route) => {
    await new Promise((r) => setTimeout(r, 1500))
    await route.continue()
  })
  await page.goto('/')
  await page.getByRole('button', { name: /^Occupied \d/ }).click()
  await page.getByRole('button', { name: /^101\b/ }).click()
  await page.getByRole('dialog', { name: 'Room 101' }).getByRole('button', { name: 'Check out' }).click()

  await page.getByRole('button', { name: /^Dirty \d/ }).click()
  await page.getByRole('button', { name: /^101\b/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Room 101' })
  await expect(sheet.getByRole('button', { name: 'Ravi' })).toBeVisible()
  await expect(sheet.getByText('No cleaning task on this room.')).toBeHidden()
})
