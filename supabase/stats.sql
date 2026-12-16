begin;
create schema if not exists stats_private;
revoke all on schema stats_private from public, anon, authenticated;
create table if not exists stats_private.owner (
  singleton boolean primary key default true check(singleton),
  uid uuid not null references auth.users(id) on delete cascade
);
create table if not exists stats_private.events (
  ts timestamptz not null default now(),
  project text not null,
  kind text not null,
  browser_id uuid not null,
  game_id uuid,
  check ((project='calc' and kind in ('view','calculate','share') and game_id is null)
    or (project='game' and ((kind='view' and game_id is null)
      or (kind in ('start','win','loss') and game_id is not null))))
);
alter table stats_private.events enable row level security;
alter table stats_private.owner enable row level security;
revoke all on all tables in schema stats_private from anon, authenticated, public;
create index if not exists stats_time on stats_private.events(ts);
create unique index if not exists one_game_event on stats_private.events
  (game_id,(kind='start')) where game_id is not null;

create or replace function public.log_stat(site text, action text, visitor uuid, run_id uuid)
returns void language sql security invoker set search_path = '' as $$
  insert into stats_private.events(project,kind,browser_id,game_id)
  values(site,action,visitor,run_id) on conflict do nothing;
$$;
revoke all on function public.log_stat(text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.log_stat(text,text,uuid,uuid) to anon;
grant usage on schema stats_private to anon,authenticated;
grant insert(project,kind,browser_id,game_id) on stats_private.events to anon;
drop policy if exists record_events on stats_private.events;
create policy record_events on stats_private.events for insert to anon with check
  (project in ('game','calc') and browser_id is not null and ts=now());

create or replace function stats_private.report(days integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select from stats_private.owner where uid=auth.uid()) then
    raise insufficient_privilege using message='Owner only';
  end if;
  if days is null or days not in (7,30,90) then raise exception 'Invalid period'; end if;
  return (
    with events as (
      select *, (ts at time zone 'Europe/Moscow')::date as day
      from stats_private.events
      where ts >= (((now() at time zone 'Europe/Moscow')::date - (days-1))::timestamp at time zone 'Europe/Moscow')
    ), report as (
      select e.project,e.day,
        count(*) filter(where e.kind='view') as views,
        count(distinct e.browser_id) as visitors,
        count(distinct e.browser_id) filter(where e.kind in ('calculate','start')) as users,
        count(*) filter(where e.kind in ('calculate','start')) as actions,
        count(*) filter(where e.kind='share') as shares,
        count(f.game_id) as finishes, count(*) filter(where f.kind='win') as wins
      from events e left join events f on e.kind='start' and f.kind in ('win','loss')
        and e.game_id=f.game_id and e.browser_id=f.browser_id
      group by grouping sets ((e.project,e.day),(e.project))
    )
    select jsonb_build_object('today',(now() at time zone 'Europe/Moscow')::date,
      'rows',coalesce(jsonb_agg(to_jsonb(report)),'[]'::jsonb)) from report
  );
end $$;
revoke all on function stats_private.report(integer) from public,anon,authenticated;
grant execute on function stats_private.report(integer) to authenticated;
create or replace function public.read_stats(days integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select stats_private.report(days);
$$;
revoke all on function public.read_stats(integer) from public,anon,authenticated;
grant execute on function public.read_stats(integer) to authenticated;
commit;
