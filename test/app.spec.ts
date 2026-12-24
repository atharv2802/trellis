import { expect, test, type Page } from '@playwright/test'

/* Every test starts with a fresh made-up household, on Wednesday 23 December 2026 at 1:27pm. */
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
  await page.clock.install({ time: new Date('2026-12-23T13:27:00+05:30') })
  await page.goto('/')
  await expect(page.getByText('Good afternoon, Kabir.')).toBeVisible()
})
/* Opens a page, and waits until its parts have risen into place. */
const open = async (page: Page, name: string) => {
  await page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button', { name, exact: true })
    .first()
    .click()
  await page.evaluate(async () => {
    const parts = [...document.querySelectorAll('.hero, main > *')]
    await Promise.all(parts.flatMap((e) => e.getAnimations()).map((a) => a.finished))
  })
}
const said = (page: Page) => page.locator('.toast.show')
const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const block = (page: Page, name: string, day: string) =>
  page.locator(`[data-day='${day}'] .evb:not(.ghost)`).filter({ hasText: name })
const beMira = async (page: Page) => {
  await page.getByRole('button', { name: 'Me', exact: true }).first().click()
  await page.getByRole('button', { name: 'Be Mira' }).click()
  await expect(page.getByText('Good afternoon, Mira.')).toBeVisible()
}
/* The clock stands still until a test moves it, so a slow computer reads the same time. */
const focus = async (page: Page) => {
  await page.clock.pauseAt(new Date('2026-12-23T13:30:00+05:30'))
  await open(page, 'Focus')
}
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
}
const middle = async (page: Page, selector: string) => {
  const box = (await page.locator(selector).first().boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, ...{ box } }
}

test('a full head sorts itself, and is still there after a reload', async ({ page }) => {
  await page
    .getByLabel('One thought per line')
    .fill(
      'dentist tue 4pm\ndinner with Mira sat 8pm\nbuy candles\npaid 400 for lunch\ndrank 2 glasses',
    )
  await page.getByRole('button', { name: 'Sort it' }).click()
  await expect(page.getByLabel('Where Dinner with Mira goes')).toHaveValue('Both planners')
  await page.getByRole('button', { name: 'Save all 5' }).click()
  await expect(said(page)).toHaveText('Saved. 1 thing to finish in Tandem.')
  await expect(card(page, 'Water')).toContainText('7 of 8 glasses')
  await page.waitForTimeout(400)
  await page.reload()
  await expect(card(page, 'Clear your head')).toContainText('Paid 400 for lunch')
  await open(page, 'Week')
  await expect(page.getByRole('button', { name: 'Buy candles' })).toBeVisible()
  await expect(block(page, 'Dinner with Mira', '2026-12-26')).toHaveClass(/both-c/)
  await page.getByRole('button', { name: 'Later' }).click()
  await expect(block(page, 'Dentist', '2026-12-29')).toContainText('4pm')
})

test('ticks, water and habits move the garden', async ({ page }) => {
  const done = page.locator('.race .sprig b')
  const before = Number(await done.textContent())
  await page.getByRole('button', { name: 'Call the bank', exact: true }).click()
  await page.getByRole('button', { name: 'Phone down by 10', exact: true }).click()
  await expect(done).toHaveText(String(before + 2))
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Pour a glass' }).click()
  await expect(card(page, 'Water')).toContainText('8 of 8 glasses')
  await expect(done).toHaveText(String(before + 3))
})

test('a habit with minutes runs a timer until its goal', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Spanish' }).click()
  await page.clock.runFor('02:00')
  await expect(page.locator('.tile').filter({ hasText: 'Spanish' })).toContainText('6 of 10 min')
  await page.clock.runFor('04:05')
  await expect(page.locator('.tile').filter({ hasText: 'Spanish' })).toHaveClass(/done/)
})

test('plans move, stretch and appear by dragging, and undo takes them back', async ({ page }) => {
  await open(page, 'Week')
  await page.locator('.wg').scrollIntoViewIfNeeded()
  const dentist = block(page, 'Dentist', '2026-12-23')
  await dentist.scrollIntoViewIfNeeded()
  const from = (await dentist.boundingBox())!
  const friday = (await page.locator(".col[data-day='2026-12-25']").boundingBox())!
  const grip = { x: from.x + 20, y: from.y + 8 }
  await drag(page, grip, { x: friday.x + 40, y: grip.y - 96 })
  await expect(said(page)).toContainText('Dentist moved to Fri')
  await expect(block(page, 'Dentist', '2026-12-25')).toContainText('2pm')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(dentist).toContainText('4pm')

  const edge = (await dentist.boundingBox())!
  const bottom = { x: edge.x + edge.width / 2, y: edge.y + edge.height - 3 }
  await drag(page, bottom, { x: bottom.x, y: bottom.y + 36 })
  await expect(said(page)).toContainText('Dentist is now 1 h 30 min')

  await drag(page, { x: friday.x + 30, y: from.y }, { x: friday.x + 30, y: from.y + 90 })
  await expect(page.getByLabel('How long')).toHaveValue('120')
  await expect(page.getByLabel('Time')).toHaveValue('16:00')
  await page.getByLabel('What').fill('Bake bread')
  await page.getByRole('button', { name: 'Add it' }).click()
  await expect(block(page, 'Bake bread', '2026-12-25')).toBeVisible()
})

test('something from the list becomes a plan', async ({ page }) => {
  await open(page, 'Week')
  const at = await middle(page, '.loose')
  const day = (await page.locator(".cell[data-day='2026-12-24']").boundingBox())!
  await drag(page, at, { x: day.x + 30, y: day.y + 20 })
  await expect(said(page)).toContainText('Buy flowers: Thu 24 Dec')
  await expect(page.locator('.loose')).toHaveCount(2)
})

test('one day of a repeating plan changes without the others', async ({ page }) => {
  await open(page, 'Week')
  await block(page, 'Deep work', '2026-12-24').click()
  await expect(page.getByRole('combobox', { name: /^Change/ })).toHaveValue('one')
  await page.getByLabel('What').fill('Library day')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(block(page, 'Library day', '2026-12-24')).toBeVisible()
  await expect(block(page, 'Deep work', '2026-12-24')).toHaveCount(0)
  await expect(block(page, 'Deep work', '2026-12-25')).toBeVisible()
  await block(page, 'Deep work', '2026-12-25').click()
  await page.getByRole('combobox', { name: /^Change/ }).selectOption('all')
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.evb').filter({ hasText: 'Deep work' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(block(page, 'Deep work', '2026-12-25')).toBeVisible()
})

test('a shared plan is in both planners, and each planner is its owner’s', async ({ page }) => {
  await open(page, 'Week')
  await page.getByLabel('Add to the week').fill('picnic together sun 1pm')
  await page.keyboard.press('Enter')
  await expect(block(page, 'Picnic together', '2026-12-27')).toHaveClass(/both-c/)
  await page.waitForTimeout(400)
  await beMira(page)
  await open(page, 'Week')
  await block(page, 'Picnic together', '2026-12-27').click()
  await page.getByLabel('What').fill('Picnic by the river')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(block(page, 'Picnic by the river', '2026-12-27')).toBeVisible()
  await page.getByRole('button', { name: 'Kabir’s' }).click()
  await block(page, 'Dentist', '2026-12-23').click()
  await expect(said(page)).toContainText('only Kabir can change it')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('goals, the board and the bookshelf', async ({ page }) => {
  await open(page, '2027')
  await page.getByLabel('My word for 2027').fill('Brave')
  await page.getByLabel('New goal').fill('Read 12 books')
  await page.getByRole('button', { name: 'Plant it' }).click()
  const goal = page.locator('article').filter({ hasText: 'Read 12 books' })
  await expect(goal).toContainText('Counts by itself from your bookshelf')
  await page.getByLabel('Add a step to Run a half marathon').fill('Find a running friend')
  await page.keyboard.press('Enter')
  await expect(page.locator('article').first()).toContainText('2 of 5 steps')

  await page.getByRole('button', { name: 'Finished it' }).click()
  await expect(said(page)).toContainText('The Long Way Home is on your shelf.')
  await expect(page.locator('.frame')).toContainText('7')
  await page.getByRole('slider', { name: /^Fun/ }).fill('9')

  await page.getByRole('button', { name: 'Board', exact: true }).click()
  await page.getByLabel('What you want').fill('a red bicycle')
  await page.getByLabel('Your photo').setInputFiles('public/icon-512.png')
  await page.getByLabel('For both of us').check()
  await page.getByRole('button', { name: 'Pin it' }).click()
  const pin = page.locator('.pin').filter({ hasText: 'A red bicycle' })
  await expect(pin.locator('img')).toBeVisible()
  await pin.hover()
  await page.getByRole('button', { name: 'Take down A red bicycle' }).click()
  await expect(pin).toHaveCount(0)
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(pin.locator('img')).toBeVisible()
  await page.waitForTimeout(400)
  await page.reload()
  await open(page, '2027')
  await expect(page.getByLabel('My word for 2027')).toHaveValue('Brave')
  await expect(page.getByRole('slider', { name: /^Fun/ })).toHaveValue('9')
  await page.getByRole('button', { name: 'Board', exact: true }).click()
  await expect(pin.locator('img')).toBeVisible()
})

test('notes are shared, become plans, and the journal keeps the day', async ({ page }) => {
  await open(page, 'Notes')
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.getByLabel('Title').fill('Trip')
  await page.getByLabel('Note', { exact: true }).last().fill('book the taxi fri 9am\nbuy a map')
  await page.getByRole('button', { name: 'Share with Mira' }).click()
  await expect(said(page)).toContainText('Mira can now read and change this.')
  await page.getByRole('button', { name: 'Turn into plans' }).click()
  await expect(page.getByLabel('Where Book the taxi goes')).toHaveValue('My planner')
  await page.getByRole('button', { name: 'Save all 2' }).click()
  await open(page, 'Notes')
  await page.getByRole('button', { name: 'Journal', exact: true }).click()
  await page.getByRole('textbox', { name: 'Diary' }).fill('A slow, good day.')
  await page.getByRole('button', { name: 'Day before' }).click()
  await expect(page.getByRole('textbox', { name: 'Diary' })).toHaveValue(
    'Hard thing done before lunch.',
  )
  await page.waitForTimeout(400)
  await beMira(page)
  await open(page, 'Notes')
  await expect(page.locator('.nitem').filter({ hasText: 'Trip' })).toBeVisible()
  await page.getByRole('button', { name: 'Kabir’s' }).click()
  await page.getByRole('button', { name: 'Journal', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Diary' })).toHaveValue('A slow, good day.')
  await expect(page.getByRole('textbox', { name: 'Diary' })).not.toBeEditable()
})

test('every card is on to start with, and each can be put away', async ({ page }) => {
  await expect(page.locator('main > .card')).toHaveCount(15)
  await open(page, 'Me')
  await page.getByRole('switch', { name: 'Water', exact: true }).click()
  await page.getByLabel('New habit').fill('Stretch 10 min')
  await page.keyboard.press('Enter')
  await open(page, 'Today')
  await expect(page.locator('main > .card')).toHaveCount(14)
  await expect(page.locator('.tile').filter({ hasText: 'Stretch' })).toContainText('0 of 10 min')
  await page.getByRole('slider', { name: 'Hours slept' }).press('ArrowRight')
  await expect(card(page, 'Sleep')).toContainText('7 h 45 min')
  await page.getByRole('button', { name: 'Begin' }).click()
  await open(page, 'Week') // it goes on while another page is open
  await page.clock.runFor('01:01')
  await open(page, 'Today')
  await expect(card(page, 'Breathe')).toContainText('1 min today')
})

test('a whole focus session plants a tree, and a break follows', async ({ page }) => {
  await focus(page)
  const time = page.getByRole('timer')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const trees = card(page, 'Forest').locator('span > .tree')
  await card(page, 'Forest').getByRole('button', { name: 'Today' }).click()
  await expect(trees).toHaveCount(2)
  await button('Pine').click()
  await page.getByLabel('What are you working on?').fill('Write the letter')
  await button('Start').click()
  await page.clock.runFor('10:00')
  await expect(time).toHaveText('15:00')
  await button('Pause').click()
  await page.clock.runFor('30:00')
  await expect(time).toHaveText('15:00')
  await button('Go on').click()

  await open(page, 'Week') // it goes on while another page is open, and after a reload
  await page.clock.runFor('05:00')
  await expect(page).toHaveTitle('10:00 focus')
  await page.reload()
  await open(page, 'Focus')
  await expect(time).toHaveText('10:00')
  await page.clock.runFor('10:01')
  await expect(said(page)).toContainText('Pine planted in your forest. Take 5 minutes.')
  await expect(page.getByText('Short break', { exact: true }).first()).toBeVisible()
  await card(page, 'Forest').getByRole('button', { name: 'Today' }).click()
  await expect(trees).toHaveCount(3)
  await expect(card(page, 'Where the time went')).toContainText('Write the letter')

  await page.clock.runFor('05:00')
  await expect(button('Start')).toBeVisible()
  await button('Start').click()
  await page.clock.runFor('25:01') // the fourth of the day
  await expect(page.getByText('Long break', { exact: true })).toBeVisible()
})

test('stopping early plants nothing, and undo goes on', async ({ page }) => {
  await focus(page)
  const forest = card(page, 'Forest')
  await forest.getByRole('button', { name: 'Today' }).click()
  await page.getByRole('button', { name: 'Focus on Call the bank' }).click()
  await page.clock.runFor('10:00')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(said(page)).toContainText('no tree this time')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('timer')).toHaveText('15:00')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(forest).toContainText('2 trees')
  await forest.getByRole('button', { name: /Mira’s/ }).click()
  await expect(forest).toContainText('3 trees')
  await forest.getByRole('button', { name: /Both/ }).click()
  await expect(forest).toContainText('5 trees')
})

test('a session that ended while Trellis was closed still counts', async ({ page }) => {
  await focus(page)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await page.goto('about:blank')
  await page.clock.runFor('02:00:00')
  await page.goto('/')
  await open(page, 'Focus')
  await page.clock.runFor(100)
  await expect(page.getByText('3 trees planted today.')).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText('25:00')
})

test('the Sunday review closes one week and starts the next', async ({ page }) => {
  await open(page, 'Week')
  await page.getByRole('button', { name: 'Sunday review' }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('We cooked twice.')
  await page.getByLabel('What went well').fill('Slept early')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('listitem')
    .filter({ hasText: 'Buy flowers' })
    .getByText('Let it go')
    .click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByLabel('Thing 1').fill('Send the proposal')
  await page.getByRole('button', { name: 'Close the week' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Dec 28')
  await expect(page.locator('.loose')).toHaveCount(2)
})

for (const width of [390, 360]) {
  test.describe(`a phone ${width} wide`, () => {
    test.use({ viewport: { width, height: 780 }, hasTouch: true, isMobile: true })
    test('nothing is wider than the screen', async ({ page }) => {
      for (const name of ['Today', 'Week', 'Focus', '2027', 'Notes']) {
        await open(page, name)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      }
    })
    test('a held plan follows the finger, and a swipe does not move it', async ({ page }) => {
      await open(page, 'Week')
      const lunch = block(page, 'Lunch together', '2026-12-23')
      await lunch.evaluate((e) => e.scrollIntoView({ block: 'center' }))
      const box = (await lunch.boundingBox())!
      const [x, y] = [box.x + 30, box.y + 12]
      const next = (await page.locator(".col[data-day='2026-12-24']").boundingBox())!
      const phone = await page.context().newCDPSession(page)
      const touch = (type: string, ...points: number[][]) =>
        phone.send('Input.dispatchTouchEvent', {
          type: type as 'touchStart',
          touchPoints: points.map(([x, y]) => ({ x, y })),
        })
      await touch('touchStart', [x, y])
      await page.clock.runFor(350)
      await touch('touchMove', [x + 20, y + 20])
      await touch('touchMove', [next.x + 40, y + 48])
      await expect(page.locator('.ghost')).toContainText('2pm')
      await touch('touchEnd')
      await expect(block(page, 'Lunch together', '2026-12-24')).toContainText('2pm')

      const again = (await block(page, 'Dentist', '2026-12-23').boundingBox())!
      await touch('touchStart', [again.x + 30, again.y + 10])
      await touch('touchMove', [again.x + 30, again.y - 60])
      await touch('touchEnd')
      await expect(block(page, 'Dentist', '2026-12-23')).toContainText('4pm')
    })
  })
}

test('a first day with nothing filled in', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.planner = JSON.stringify({ items: [], days: [], photos: {}, wishes: [] })
  })
  await page.reload()
  await expect(page.locator('.tale')).toContainText('Each thing you finish opens a flower')
  await page.getByRole('button', { name: 'Drink water' }).click()
  await page.getByLabel('Add to the Top 3').first().fill('Call the bank')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Call the bank', exact: true }).click()
  await expect(page.locator('.race .sprig')).toContainText('1 of 2')
  for (const name of ['Week', '2027', 'Notes', 'Me']) await open(page, name)
  await expect(page.getByRole('switch', { name: 'Water', exact: true })).toBeChecked()
})

test('the credit is on every page, above the phone navigation', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  const maker = page.getByRole('link', { name: /Developed by Atharv/ })
  for (const name of ['Week', 'Focus', '2027', 'Notes', 'Me', 'Today']) {
    await open(page, name)
    await expect(page.locator('.world')).toHaveAttribute(
      'data-page',
      name === '2027' ? 'Year' : name,
    )
    await expect(maker).toHaveAttribute('href', 'https://github.com/atharv2802/trellis')
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    const [link, nav] = [await maker.boundingBox(), await page.locator('.mnav').boundingBox()]
    expect(link!.y + link!.height).toBeLessThan(nav!.y)
    const note = (await page.locator('footer').boundingBox())!
    expect(note.y + note.height).toBeLessThan(link!.y)
  }
})
