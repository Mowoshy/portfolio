create table if not exists public.river_fish (
  id uuid primary key default gen_random_uuid(),
  author text not null,
  network text not null,
  pixels jsonb not null check (jsonb_array_length(pixels) = 256),
  note text not null check (char_length(note) <= 140),
  created_at timestamptz not null default now(),
  hidden boolean not null default false
);
create table if not exists public.river_reports (
  fish_id uuid references public.river_fish(id) on delete cascade,
  reporter text not null,
  network text not null,
  created_at timestamptz not null default now(),
  primary key (fish_id, reporter)
);
alter table public.river_fish enable row level security;
alter table public.river_reports enable row level security;
revoke all on public.river_fish, public.river_reports from anon, authenticated;
create index if not exists river_release_limit on public.river_fish(network, created_at);
create index if not exists river_report_limit on public.river_reports(network, created_at);

create or replace function public.release_river_fish(visitor text, network text, drawing jsonb, message text)
returns jsonb language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('release:' || network, 0));
  if (select count(*) from public.river_fish f where f.network = release_river_fish.network
      and f.created_at > now() - interval '1 minute') >= 3 then
    return '{"limited":true}'::jsonb;
  end if;
  insert into public.river_fish(author,network,pixels,note) values(visitor,network,drawing,message);
  return '{"ok":true}'::jsonb;
end;
$$;

create or replace function public.catch_river_fish(visitor text, seen uuid[])
returns jsonb language sql volatile set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'pixels', f.pixels, 'note', f.note)
    from public.river_fish f
    where f.author <> visitor and not f.hidden and not (f.id = any(seen))
    order by random() limit 1;
$$;

create or replace function public.report_river_fish(visitor text, network text, fish_id uuid)
returns jsonb language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('report:' || network, 0));
  if (select count(*) from public.river_reports r where r.network = report_river_fish.network
      and r.created_at > now() - interval '1 minute') >= 5 then
    return '{"limited":true}'::jsonb;
  end if;
  perform 1 from public.river_fish f where f.id = fish_id and f.author <> visitor for update;
  if not found then return '{"missing":true}'::jsonb; end if;
  insert into public.river_reports values(fish_id,visitor,network,now()) on conflict do nothing;
  if (select count(distinct r.network) from public.river_reports r where r.fish_id = report_river_fish.fish_id) >= 3 then
    update public.river_fish f set hidden = true where f.id = fish_id;
  end if;
  return '{"ok":true}'::jsonb;
end;
$$;

revoke execute on function public.release_river_fish(text,text,jsonb,text),
  public.catch_river_fish(text,uuid[]), public.report_river_fish(text,text,uuid)
  from public, anon, authenticated;
grant execute on function public.release_river_fish(text,text,jsonb,text),
  public.catch_river_fish(text,uuid[]), public.report_river_fish(text,text,uuid)
  to service_role;

