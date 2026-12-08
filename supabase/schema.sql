-- Nuestros Gastos: esquema de sincronización. Ejecutar una vez en Supabase > SQL Editor.

-- 1) Tablas
create table public.households (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
  created_at timestamptz not null default now()
);

create table public.members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  person text not null check (person in ('a', 'b')),
  primary key (household_id, user_id),
  unique (household_id, person)
);

-- gastos, categorías, sueldos, gastos fijos y ajustes (un registro por fila)
create table public.records (
  household_id uuid not null references public.households(id) on delete cascade,
  kind text not null check (kind in ('expense', 'category', 'recurring', 'income', 'settings')),
  id text not null,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (household_id, kind, id)
);

-- ahorros e inversiones: solo guarda el sobre CIFRADO, el servidor no puede leerlo
create table public.vaults (
  household_id uuid primary key references public.households(id) on delete cascade,
  envelope jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2) Funciones
create function public.my_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.members where user_id = auth.uid() limit 1
$$;

create function public.create_household() returns uuid
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'no autenticado'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    return public.my_household();
  end if;
  insert into public.households default values returning id into h;
  insert into public.members (household_id, user_id, person) values (h, auth.uid(), 'a');
  return h;
end $$;

create function public.join_household(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'no autenticado'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'ya pertenecés a un hogar';
  end if;
  select id into h from public.households where invite_code = lower(trim(code));
  if h is null then raise exception 'código inválido'; end if;
  insert into public.members (household_id, user_id, person) values (h, auth.uid(), 'b');
  return h;
exception when unique_violation then
  raise exception 'el hogar ya está completo';
end $$;

create function public.touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create trigger t_records_touch before insert or update on public.records
  for each row execute function public.touch();
create trigger t_vaults_touch before insert or update on public.vaults
  for each row execute function public.touch();

-- 3) Seguridad: cada usuario solo ve los datos de su hogar
alter table public.households enable row level security;
alter table public.members    enable row level security;
alter table public.records    enable row level security;
alter table public.vaults     enable row level security;

create policy households_read on public.households for select to authenticated
  using (id = public.my_household());
create policy members_read on public.members for select to authenticated
  using (household_id = public.my_household());
create policy records_all on public.records for all to authenticated
  using (household_id = public.my_household()) with check (household_id = public.my_household());
create policy vaults_all on public.vaults for all to authenticated
  using (household_id = public.my_household()) with check (household_id = public.my_household());

-- 4) Permisos explícitos (nada queda abierto al público anónimo)
grant select on public.households, public.members to authenticated;
grant select, insert, update, delete on public.records, public.vaults to authenticated;

revoke execute on function public.my_household(), public.create_household(), public.join_household(text) from public, anon;
grant execute on function public.my_household(), public.create_household(), public.join_household(text) to authenticated;

-- 5) Tiempo real: que lo que carga uno le aparezca al otro al instante
alter publication supabase_realtime add table public.records, public.vaults;
