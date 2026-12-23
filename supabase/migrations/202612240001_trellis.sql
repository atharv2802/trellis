-- Trellis shares one Supabase project with Tandem and Lantern: the same two people and the same
-- sign-in. Its own data lives in this schema. From the other two it only reads: the members, which
-- bills are due (never an amount), and the days planned for a wish.
create schema trellis;
revoke all on schema trellis from public, anon, authenticated;

-- Everything a person writes down. An item without an owner belongs to both of them.
create table trellis.items (
  id uuid primary key,
  owner uuid references tandem.members on delete cascade,
  kind text not null check (kind in ('plan','todo','habit','streak','goal','book','note','pin','me')),
  data jsonb not null check (jsonb_typeof(data)='object' and length(data::text)<=20000),
  photo text check (length(photo)<=400000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'),
  version int not null default 1, -- a save made on an older version is refused
  added_at timestamptz not null default now(),
  reminded timestamp, -- the last start a reminder went out for
  check (owner is not null or kind in ('plan','note','pin')),
  check (kind<>'me' or id=owner)
);
-- What a person logged on a day: water, sleep, mood, their line and so on.
create table trellis.days (
  member uuid references tandem.members on delete cascade,
  day date check (day between '2000-01-01' and '2100-01-01'),
  data jsonb not null check (jsonb_typeof(data)='object' and length(data::text)<=20000),
  primary key (member,day)
);
-- Phones that want notifications. Only real push services are allowed, because the server posts
-- to these addresses.
create table trellis.devices (
  endpoint text primary key check (length(endpoint)<1000 and
    endpoint ~ '^https://(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)/'),
  member uuid not null references tandem.members on delete cascade,
  keys jsonb not null
);
create table trellis.news (
  id bigint generated always as identity primary key,
  member uuid not null references tandem.members on delete cascade, -- who it is for
  said text not null,
  about text not null
);
alter table trellis.items enable row level security;
alter table trellis.days enable row level security;
alter table trellis.devices enable row level security;
alter table trellis.news enable row level security;
revoke all on all tables in schema trellis from public, anon, authenticated;

create function trellis.now() returns timestamp language sql stable set search_path='' as $$
  select now() at time zone 'Asia/Kolkata'
$$;
-- "7pm" or "7:30pm"
create function trellis.clock(minutes int) returns text language sql immutable set search_path='' as $$
  select ltrim(to_char(time '00:00'+minutes*interval '1 minute',case when minutes%60=0 then 'HH12am' else 'HH12:MIam' end),'0')
$$;

-- Bills still to come this month and next. A bill was paid once a month, around the same day, in at
-- least two of the last three months, as in Tandem's own forecast. Amounts never leave this function.
create function trellis.bills(this_month date default date_trunc('month',trellis.now())::date)
returns table(name text, day date) language sql stable set search_path='' as $$
  with paid as (
    select tandem.merchant_key(merchant) as shop, merchant, category, amount, paid_at,
        date_trunc('month',paid_at)::date as month, extract(day from paid_at)::int as d
      from tandem.entries where kind='Expense'
        and paid_at>=this_month-interval '3 months' and paid_at<this_month+interval '1 month'
  ), usual as (
    select shop, (array_agg(merchant order by paid_at desc))[1] as name, max(d) as d
      from paid where month<this_month group by shop
      having count(*)>=2 and count(distinct month)=count(*) and max(d)-min(d)<=7
        and max(amount)<=min(amount)*case when (array_agg(category order by paid_at desc))[1]
          in ('Utilities','Subscriptions') then 2 else 1.1 end
  )
  select u.name, least(m+u.d-1,(m+interval '1 month')::date-1)
    from usual u, unnest(array[this_month,(this_month+interval '1 month')::date]) m
    where m>this_month or not exists(select 1 from paid p where p.shop=u.shop and p.month=this_month)
$$;

-- Tables stay private. Every function below first checks who is signed in.
create function public.trellis() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := tandem.member();
begin
  return jsonb_build_object(
    'me',actor,
    'members',(select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name) order by m.name,m.id) from tandem.members m),
    'items',coalesce((select jsonb_agg(i.data||jsonb_build_object('id',i.id,'owner',i.owner,'kind',i.kind,
      'version',i.version,'photo',i.photo is not null) order by i.added_at,i.id) from trellis.items i),'[]'),
    'days',coalesce((select jsonb_agg(jsonb_build_object('member',d.member,'day',d.day,'data',d.data)) from trellis.days d),'[]'),
    'bills',coalesce((select jsonb_agg(b) from trellis.bills() b),'[]'),
    'wishes',coalesce((select jsonb_agg(jsonb_build_object('name',w.name,'day',w.plan_on)) from lantern.wishes w
      where w.plan_on is not null and w.done_on is null),'[]'));
end $$;

-- Saves an item and answers with its new version. The first save has version 0.
create function public.trellis_save(item jsonb) returns int language plpgsql security definer set search_path='' as $$
declare
  actor uuid := tandem.member();
  target uuid := (item->>'id')::uuid;
  holder uuid := (item->>'owner')::uuid;
  body jsonb := item-array['id','owner','kind','version','photo'];
  old trellis.items;
  saved int;
begin
  if holder<>actor then raise exception 'Only its owner can change this' using errcode='42501'; end if;
  if item->>'kind'='plan' and ((body->>'date')::date is null or length(trim(body->>'title')) not between 1 and 120
    or coalesce((body->>'t')::int,0) not between 0 and 1439) then raise exception 'A plan needs a name and a day'; end if;
  if (item->>'version')::int=0 then
    insert into trellis.items(id,owner,kind,data) values(target,holder,item->>'kind',body)
      on conflict (id) do nothing returning version into saved;
  else
    select * into old from trellis.items where id=target and version=(item->>'version')::int
      and kind=item->>'kind' and (owner is null or owner=actor) for update;
    update trellis.items set owner=holder,data=body,version=version+1 where id=old.id returning version into saved;
  end if;
  if saved is null then raise exception 'This has just changed' using errcode='P0002'; end if;
  -- A plan that becomes shared is news to the other person, unless they turned that off.
  if holder is null and item->>'kind'='plan' and (old.id is null or old.owner is not null) then
    insert into trellis.news(member,said,about)
      select o.id, m.name||' shared a plan', (body->>'title')||', '||to_char((body->>'date')::date,'FMDy FMDD Mon')
          ||coalesce(' at '||trellis.clock((body->>'t')::int),'')
        from tandem.members m, tandem.members o where m.id=actor and o.id<>actor
          and not exists(select 1 from trellis.items where id=o.id and data->'tell'='false');
  end if;
  return saved;
end $$;

create function public.trellis_drop(target uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := tandem.member();
begin
  delete from trellis.items where id=target and (owner is null or owner=actor) and kind<>'me';
  if not found then raise exception 'This has just changed' using errcode='P0002'; end if;
end $$;

-- Adds to a day. Only the parts that are named change, so two phones do not undo each other.
create function public.trellis_log(on_day date, part jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
  insert into trellis.days values(tandem.member(),on_day,part)
    on conflict (member,day) do update set data=trellis.days.data||excluded.data;
end $$;

-- A photo is fetched on its own, so that opening Trellis stays quick.
create function public.trellis_photo(target uuid) returns text language plpgsql stable security definer set search_path='' as $$
begin
  perform tandem.member();
  return (select photo from trellis.items where id=target);
end $$;
create function public.trellis_set_photo(target uuid, picture text) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := tandem.member();
begin
  update trellis.items set photo=picture where id=target and kind='pin' and (owner is null or owner=actor);
  if not found then raise exception 'This has just changed' using errcode='P0002'; end if;
end $$;

-- Without keys, the phone goes quiet.
create function public.trellis_device(address text, secrets jsonb) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := tandem.member();
begin
  if secrets is null then
    delete from trellis.devices where endpoint=address and member=actor;
  else
    insert into trellis.devices values(address,actor,secrets)
      on conflict(endpoint) do update set member=actor,keys=secrets;
  end if;
end $$;

-- Runs every minute. A plan that starts within its reminder is announced once, to whoever it is for.
create function trellis.remind(at timestamp default trellis.now()) returns boolean language sql set search_path='' as $$
  with due as (
    select i.id, i.owner, i.data->>'title' as title, (i.data->>'t')::int as t, d.day+(i.data->>'t')::int*interval '1 minute' as start
      from trellis.items i, (values (at::date),(at::date+1)) d(day)
      where i.kind='plan' and i.data->>'t' is not null and coalesce((i.data->>'remind')::int,0)>0
        and case when jsonb_array_length(i.data->'rep')=0 then (i.data->>'date')::date=d.day
          else (i.data->>'date')::date<=d.day and i.data->'rep' @> to_jsonb(extract(dow from d.day)::int)
            and not i.data->'skip' ? d.day::text end
        and not i.data->'done' ? d.day::text
  ), told as (
    update trellis.items i set reminded=due.start from due where i.id=due.id
      and at between due.start-(i.data->>'remind')::int*interval '1 minute' and due.start
      and i.reminded is distinct from due.start
      returning due.owner, due.title, due.t
  ), fresh as (
    insert into trellis.news(member,said,about) select m.id, told.title, 'At '||trellis.clock(told.t)
      from told join tandem.members m on m.id=coalesce(told.owner,m.id) returning 1
  )
  select exists(select 1 from fresh) or exists(select 1 from trellis.news)
$$;

-- Each piece of news is handed out once.
create function public.trellis_news() returns jsonb language sql security definer set search_path='' as $$
  with fresh as (delete from trellis.news where true returning member,said,about)
  select coalesce(jsonb_agg(jsonb_build_object('said',f.said,'about',f.about,
      'device',jsonb_build_object('endpoint',d.endpoint,'keys',d.keys))),'[]')
    from fresh f join trellis.devices d using (member)
$$;
-- For a phone that has removed Trellis.
create function public.trellis_drop_device(address text) returns void language sql security definer set search_path='' as $$
  delete from trellis.devices where endpoint=address
$$;

revoke all on all functions in schema trellis from public,anon,authenticated;
revoke all on function public.trellis(),public.trellis_save(jsonb),public.trellis_drop(uuid),public.trellis_log(date,jsonb),
  public.trellis_photo(uuid),public.trellis_set_photo(uuid,text),public.trellis_device(text,jsonb),
  public.trellis_news(),public.trellis_drop_device(text) from public,anon,authenticated;
grant execute on function public.trellis(),public.trellis_save(jsonb),public.trellis_drop(uuid),public.trellis_log(date,jsonb),
  public.trellis_photo(uuid),public.trellis_set_photo(uuid,text),public.trellis_device(text,jsonb) to authenticated;
grant execute on function public.trellis_news(),public.trellis_drop_device(text) to service_role;
