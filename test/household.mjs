import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

export const [kabir, mira, stranger] = [1, 2, 3].map(
  (n) => '00000000-0000-4000-8000-00000000000' + n,
)
const uuid = (n) => '00000000-0000-4000-9000-' + String(n).padStart(12, '0')

/* Only the parts of Supabase, Tandem and Lantern that Trellis leans on. */
const others = `
  create schema tandem;
  create table tandem.members(id uuid primary key, name text not null);
  create table tandem.entries(merchant text not null, category text not null default 'Utilities',
    kind text not null default 'Expense', amount bigint not null, paid_at timestamp(0) not null);
  create function tandem.member() returns uuid language plpgsql stable set search_path='' as $$
  begin
    if not exists(select 1 from tandem.members where id=auth.uid()) then
      raise exception 'Household membership required' using errcode='42501';
    end if;
    return auth.uid();
  end $$;
  create function tandem.merchant_key(label text) returns text language sql immutable as $$
    select replace(lower(label),' ','') $$;
  create schema lantern;
  create table lantern.wishes(name text not null, plan_on date, done_on date);`

export async function household() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    ${others}
    insert into tandem.members values ('${kabir}','Kabir'),('${mira}','Mira');`)
  for (const file of (await readdir('supabase/migrations')).sort())
    await db.exec(await readFile('supabase/migrations/' + file, 'utf8'))
  const as = (user, sql, values = [], role = 'authenticated') =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user])
      await tx.exec('set local role ' + role)
      return (await tx.query(`select ${sql} as result`, values)).rows[0].result
    })
  let next = 1
  return {
    db,
    as,
    load: (user = kabir) => as(user, 'public.trellis()'),
    save: (user, item) => as(user, 'public.trellis_save($1)', [item]),
    drop: (user, id) => as(user, 'public.trellis_drop($1)', [id]),
    log: (user, day, part) => as(user, 'public.trellis_log($1,$2)', [day, part]),
    remind: async (at) =>
      (await db.query('select trellis.remind($1::timestamp) as r', [at])).rows[0].r,
    news: () => as(null, 'public.trellis_news()', [], 'service_role'),
    plan: (owner, more = {}) => ({
      id: uuid(next++),
      owner,
      kind: 'plan',
      version: 0,
      title: 'Dentist',
      date: '2026-12-29',
      t: 960,
      dur: 30,
      rep: [],
      remind: 30,
      done: [],
      skip: [],
      ...more,
    }),
  }
}
