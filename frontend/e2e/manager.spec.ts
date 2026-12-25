import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { findAlerts, fixAll } from '../src/manager/plan.ts'
import { advance, copy, forecast, plans, start } from '../src/manager/sim.ts'

// ---------- the rules, without a browser ----------

test('the sample hotel has 500 rooms and starts the same every time', () => {
  expect(plans).toHaveLength(500)
  expect(new Set(plans.map((p) => p.number)).size).toBe(500)
  expect(advance(start, 660)).toEqual(advance(advance(start, 500), 660))
})

test('no two alerts suggest the same spare room', () => {
  const w = advance(start, 11 * 60)
  const moves = findAlerts(w, forecast(w)).flatMap((a) => a.fixes.slice(0, 1)).map((f) => f.label).filter((l) => l.startsWith('Move'))
  expect(moves.length).toBeGreaterThan(1)
  expect(new Set(moves).size).toBe(moves.length)
})

test('fixing everything once an hour means nobody waits; doing nothing means many do', () => {
  const guestMinutes = (fix: boolean) => {
    let w = start
    let total = 0
    while (w.t < 23 * 60) {
      if (fix && w.t % 60 === 0) fixAll((w = copy(w)))
      w = advance(w, w.t + 1)
      total += w.rooms.filter((r) => r.arrival?.here && w.t > r.arrival.eta).length
    }
    return total
  }
  expect(guestMinutes(false)).toBeGreaterThan(1000)
  expect(guestMinutes(true)).toBe(0)
})

test('fixes never lose a guest or put two in one room', () => {
  const w = copy(advance(start, 13 * 60))
  const names = () => w.rooms.flatMap((r) => (r.arrival && !r.arrival.here ? [r.arrival.guest + r.arrival.eta] : [])).sort()
  const before = names()
  fixAll(w)
  expect(names()).toEqual(before)
})

// ---------- the screen ----------

const scan = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  return violations.map((v) => `${v.id}: ${v.help} (${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')})`)
}
const room = (page: Page, n: number) => page.locator('.tower').getByRole('button', { name: new RegExp(`^Room ${n}\\.`) })

test.describe('desk screen', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

  test('one click fixes a problem, one click undoes it', async ({ page }) => {
    await page.goto('/manager#11am')
    const heading = page.getByRole('heading', { level: 1 })
    const list = page.getByRole('region', { name: 'Do next' }).getByRole('listitem')
    await expect(heading).toHaveText(/4 guests waiting/)
    const before = await list.count()
    await list.first().getByRole('button', { name: /^(Move|Send)/ }).click()
    await expect(heading).toHaveText(/3 guests waiting/)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(list).toHaveCount(before)
  })

  test('any room can be assigned in two clicks', async ({ page }) => {
    await page.goto('/manager#11am')
    await room(page, 1020).click()
    const card = page.getByRole('dialog', { name: 'Room 1020' })
    await card.getByRole('button', { name: /^Send/ }).click()
    await expect(card).toBeHidden()
    await expect(room(page, 1020)).not.toHaveAccessibleName(/Nobody assigned/)
  })

  test("one click on a name shows that cleaner's rooms; search does the same", async ({ page }) => {
    await page.goto('/manager#11am')
    await page.getByRole('button', { name: /^Joseph,/ }).click()
    const shown = page.getByText(/rooms shown/)
    const text = await shown.textContent()
    await page.getByLabel('Find rooms').fill('joseph')
    await expect(shown).toHaveText(text!)
    await page.getByLabel('Find rooms').fill('dirty floor 14')
    await expect(shown).toHaveText(/^\d rooms? shown/)
  })

  test('the building works from the keyboard', async ({ page }) => {
    await page.goto('/manager#11am')
    await room(page, 2601).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowDown')
    await expect(room(page, 2502)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Room 2502' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(room(page, 2502)).toBeFocused()
  })

  for (const time of ['7am', '11am', '5pm']) {
    test(`no axe violations at ${time}`, async ({ page }) => {
      await page.goto(`/manager#${time}`)
      expect(await scan(page)).toEqual([])
    })
  }
})

test('phone: tap the building, then a room on that floor', async ({ page }) => {
  await page.goto('/manager#11am')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(await scan(page)).toEqual([])
  await room(page, 1020).click()
  const floor = page.getByRole('dialog', { name: 'Floor 10' })
  await floor.getByRole('button', { name: '1020', exact: true }).click()
  await expect(floor.getByRole('button', { name: /^Send/ })).toBeVisible()
  expect(await scan(page)).toEqual([])
})
