import assert from 'node:assert/strict'
import { test } from 'node:test'
import { household, kabir, mira, stranger } from './household.mjs'

const code = (expected) => (e) => e.code === expected

test('only the two people get in, and only through the functions', async () => {
  const { as, load, save, plan, db } = await household()
  await assert.rejects(load(stranger), code('42501'))
  await assert.rejects(save(stranger, plan(null)), code('42501'))
  await assert.rejects(as(kabir, 'count(*) from trellis.items'), code('42501'))
  await assert.rejects(as(kabir, 'public.trellis_news()'), code('42501'))
  await assert.rejects(as(kabir, 'trellis.remind()'), code('42501'))
  for (const role of ['anon', 'authenticated'])
    for (const { name } of (
      await db.query(`select p.oid::regprocedure::text as name from pg_proc p
        join pg_namespace n on n.oid=p.pronamespace where n.nspname='trellis'`)
    ).rows)
      assert.equal(
        (await db.query('select has_function_privilege($1,$2,$3) as ok', [role, name, 'execute']))
          .rows[0].ok,
        false,
        name,
      )
})

test('each planner is its owner’s, and both can read it', async () => {
  const { load, save, drop, plan } = await household()
  const mine = plan(kabir)
  assert.equal(await save(kabir, mine), 1)
  assert.equal((await load(mira)).items[0].title, 'Dentist')
  await assert.rejects(save(mira, plan(kabir)), code('42501'))
  await assert.rejects(save(mira, { ...mine, version: 1, title: 'Hers' }), code('42501'))
  await assert.rejects(save(mira, { ...mine, version: 1, owner: mira }), code('P0002'))
  await assert.rejects(save(mira, { ...mine, version: 1, owner: null }), code('P0002'))
  await assert.rejects(drop(mira, mine.id), code('P0002'))
  assert.deepEqual((await load(mira)).items, (await load(kabir)).items)
  // Habits, goals and the rest are always someone's.
  await assert.rejects(save(kabir, { ...plan(null), kind: 'habit' }), code('23514'))
})

test('a shared plan belongs to both, and an old copy cannot undo a new one', async () => {
  const { load, save, drop, plan } = await household()
  const dinner = plan(null, { title: 'Dinner' })
  assert.equal(await save(kabir, dinner), 1)
  assert.equal(await save(mira, { ...dinner, version: 1, title: 'Late dinner' }), 2)
  await assert.rejects(save(kabir, { ...dinner, version: 1, t: 60 }), code('P0002'))
  const [saved] = (await load()).items
  assert.deepEqual(saved, { ...dinner, title: 'Late dinner', version: 2, photo: false })
  await drop(kabir, dinner.id)
  assert.deepEqual((await load()).items, [])
  // Undo puts it back.
  assert.equal(await save(kabir, { ...saved, version: 0 }), 1)
})

test('a plan needs a name and a real day', async () => {
  const { save, plan } = await household()
  for (const wrong of [{ title: ' ' }, { date: null }, { date: '2026-02-30' }, { t: 1440 }])
    await assert.rejects(save(kabir, plan(kabir, wrong)))
  await save(kabir, plan(kabir, { t: null }))
})

test('settings are one per person', async () => {
  const { save, drop, load } = await household()
  const me = { id: kabir, owner: kabir, kind: 'me', version: 0, hide: ['a'] }
  await save(kabir, me)
  await assert.rejects(save(kabir, me), code('P0002'))
  await assert.rejects(save(mira, { ...me, id: kabir, owner: mira }), code('23514'))
  await assert.rejects(drop(kabir, kabir), code('P0002'))
  assert.deepEqual((await load()).items[0].hide, ['a'])
})

test('a day adds up from both phones', async () => {
  const { log, load } = await household()
  await log(kabir, '2026-12-23', { water: 3, line: 'Hello' })
  await log(kabir, '2026-12-23', { water: 4, mood: 2 })
  await log(mira, '2026-12-23', { water: 1 })
  const { days } = await load()
  assert.deepEqual(days.find((d) => d.member === kabir).data, { water: 4, line: 'Hello', mood: 2 })
  assert.deepEqual(days.find((d) => d.member === mira).data, { water: 1 })
})

test('a photo goes on a pin, and is fetched on its own', async () => {
  const { as, save, plan, load } = await household()
  const pin = { ...plan(kabir), kind: 'pin' }
  await save(kabir, pin)
  const set = (user, picture) => as(user, 'public.trellis_set_photo($1,$2)', [pin.id, picture])
  await assert.rejects(set(kabir, 'https://example.com/a.jpg'), code('23514'))
  await assert.rejects(set(mira, 'data:image/jpeg;base64,AAAA'), code('P0002'))
  await set(kabir, 'data:image/jpeg;base64,AAAA')
  assert.equal((await load()).items[0].photo, true)
  assert.equal(await as(mira, 'public.trellis_photo($1)', [pin.id]), 'data:image/jpeg;base64,AAAA')
  // Changing the words keeps the photo.
  await save(kabir, { ...pin, version: 1, title: 'New words' })
  assert.equal((await load()).items[0].photo, true)
})

test('bills come from Tandem without an amount, and wishes from Lantern', async () => {
  const { db, load } = await household()
  const pay = (shop, amount, when, category = 'Utilities', kind = 'Expense') =>
    db.query('insert into tandem.entries values($1,$2,$3,$4,$5)', [
      shop,
      category,
      kind,
      amount,
      when,
    ])
  await pay('City Power', 90000, '2026-10-05')
  await pay('CITY POWER', 120000, '2026-11-07')
  await pay('Home Rent', 2000000, '2026-10-31', 'Rent')
  await pay('Home Rent', 2000000, '2026-11-30', 'Rent')
  await pay('Water Board', 40000, '2026-10-10')
  await pay('Water Board', 40000, '2026-11-10')
  await pay('Water Board', 40000, '2026-12-09')
  await pay('Corner Café', 50000, '2026-10-03', 'Food') // cost too different
  await pay('Corner Café', 90000, '2026-11-03', 'Food')
  await pay('Fresh Bread', 5000, '2026-11-03', 'Food') // twice in a month
  await pay('Fresh Bread', 5000, '2026-11-05', 'Food')
  await pay('Gym', 5000, '2026-11-01', 'Healthcare') // only once
  await pay('Savings', 5000, '2026-10-01', 'Transfers', 'Transfer')
  await pay('Savings', 5000, '2026-11-01', 'Transfers', 'Transfer')
  const { rows } = await db.query(
    "select name, day::text from trellis.bills('2026-12-01') order by day",
  )
  assert.deepEqual(rows, [
    { name: 'CITY POWER', day: '2026-12-07' },
    { name: 'Home Rent', day: '2026-12-31' },
    { name: 'CITY POWER', day: '2027-01-07' },
    { name: 'Water Board', day: '2027-01-10' },
    { name: 'Home Rent', day: '2027-01-31' },
  ])
  // February has no 31st.
  assert.ok(
    (await db.query("select max(day)::text as d from trellis.bills('2027-01-01')")).rows[0].d <=
      '2027-02-28',
  )
  await db.exec(`insert into lantern.wishes values
    ('Mango Tree Café','2026-12-24',null),('Cabin','2026-12-20','2026-12-20'),('Lamp',null,null)`)
  const seen = await load(mira)
  assert.deepEqual(seen.wishes, [{ name: 'Mango Tree Café', day: '2026-12-24' }])
  assert.ok(!JSON.stringify(seen).includes('amount'))
})

test('a reminder goes out once, to the right people', async () => {
  const { as, save, plan, remind, news } = await household()
  const phone = (user, n) =>
    as(user, 'public.trellis_device($1,$2)', ['https://web.push.apple.com/' + n, { auth: n }])
  await phone(kabir, 'k')
  await phone(mira, 'm')
  await assert.rejects(
    as(kabir, 'public.trellis_device($1,$2)', ['https://evil.example/', {}]),
    code('23514'),
  )
  const told = async () =>
    (await news()).map((n) => `${n.device.keys.auth}: ${n.said}. ${n.about}`).sort()

  await save(kabir, plan(kabir))
  assert.equal(await remind('2026-12-29 15:29'), false)
  assert.equal(await remind('2026-12-29 15:30'), true)
  assert.deepEqual(await told(), ['k: Dentist. At 4pm'])
  assert.equal(await remind('2026-12-29 15:31'), false)
  assert.deepEqual(await told(), [])

  const film = plan(null, { title: 'Film night', date: '2026-12-30', t: 1290 })
  await save(mira, film)
  assert.deepEqual(await told(), ['k: Mira shared a plan. Film night, Wed 30 Dec at 9:30pm'])
  await remind('2026-12-30 21:05')
  assert.deepEqual(await told(), ['k: Film night. At 9:30pm', 'm: Film night. At 9:30pm'])
  // Moved to later, it reminds again.
  await save(mira, { ...film, version: 1, t: 1380 })
  await remind('2026-12-30 22:45')
  assert.equal((await told()).length, 2)

  // Every Monday, except a skipped or finished one, and just after midnight too.
  const gym = plan(kabir, {
    title: 'Gym',
    date: '2027-01-04',
    t: 5,
    rep: [1],
    skip: ['2027-01-11'],
  })
  await save(kabir, { ...gym, done: ['2027-01-18'] })
  await remind('2027-01-03 23:40')
  assert.deepEqual(await told(), ['k: Gym. At 12:05am'])
  for (const at of ['2027-01-10 23:50', '2027-01-17 23:50', '2027-01-19 23:50'])
    assert.equal(await remind(at), false)
  assert.equal(await remind('2027-01-24 23:50'), true)
})

test('someone who turned it off is not told about shared plans', async () => {
  const { as, save, plan, news } = await household()
  await as(mira, 'public.trellis_device($1,$2)', ['https://web.push.apple.com/m', {}])
  await save(mira, { id: mira, owner: mira, kind: 'me', version: 0, tell: false })
  await save(kabir, plan(null))
  assert.deepEqual(await news(), [])
})
