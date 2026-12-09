create table if not exists public.staff_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.staff_users enable row level security;

revoke all on public.staff_users from anon, authenticated;
grant select on public.staff_users to authenticated;

drop policy if exists "Staff can read own membership" on public.staff_users;
create policy "Staff can read own membership"
  on public.staff_users
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.is_avesh_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_avesh_staff() from public, anon;
grant execute on function public.is_avesh_staff() to authenticated;

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  category text not null default 'Boshqa taomlar'
    check (length(btrim(category)) between 1 and 50),
  description text not null default '' check (length(description) <= 500),
  price numeric(12, 2) not null check (price >= 0),
  image_path text not null check (length(image_path) between 1 and 255),
  is_available boolean not null default true,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.menu_items
  add column if not exists category text not null default 'Boshqa taomlar'
    check (length(btrim(category)) between 1 and 50);

alter table public.menu_items enable row level security;

revoke all on public.menu_items from anon, authenticated;
grant select on public.menu_items to anon, authenticated;
grant insert, delete on public.menu_items to authenticated;
grant update (price, is_available, category) on public.menu_items to authenticated;

drop policy if exists "Anyone can view available menu items" on public.menu_items;
create policy "Anyone can view available menu items"
  on public.menu_items
  for select
  to anon, authenticated
  using (is_available);

drop policy if exists "Avesh staff can add menu items" on public.menu_items;
create policy "Avesh staff can add menu items"
  on public.menu_items
  for insert
  to authenticated
  with check (
    (select public.is_avesh_staff())
    and created_by = (select auth.uid())
  );

drop policy if exists "Avesh staff can update menu items" on public.menu_items;
create policy "Avesh staff can update menu items"
  on public.menu_items
  for update
  to authenticated
  using ((select public.is_avesh_staff()))
  with check ((select public.is_avesh_staff()));

drop policy if exists "Avesh staff can delete menu items" on public.menu_items;
create policy "Avesh staff can delete menu items"
  on public.menu_items
  for delete
  to authenticated
  using ((select public.is_avesh_staff()));

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'menu-photos',
  'menu-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view Avesh menu photos" on storage.objects;
create policy "Anyone can view Avesh menu photos"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'menu-photos');

drop policy if exists "Avesh staff can upload menu photos" on storage.objects;
create policy "Avesh staff can upload menu photos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'menu-photos'
    and (select public.is_avesh_staff())
  );

drop policy if exists "Avesh staff can update menu photos" on storage.objects;
create policy "Avesh staff can update menu photos"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'menu-photos'
    and (select public.is_avesh_staff())
  )
  with check (
    bucket_id = 'menu-photos'
    and (select public.is_avesh_staff())
  );

drop policy if exists "Avesh staff can delete menu photos" on storage.objects;
create policy "Avesh staff can delete menu photos"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'menu-photos'
    and (select public.is_avesh_staff())
  );

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (length(btrim(customer_name)) between 2 and 100),
  customer_phone text not null check (length(btrim(customer_phone)) between 7 and 32),
  delivery_address text not null check (length(btrim(delivery_address)) between 5 and 300),
  menu_item_id uuid not null,
  item_name text not null default '',
  unit_price numeric(12, 2) not null default 0,
  delivery_distance_km numeric(8, 3) not null default 0,
  delivery_fee numeric(12, 2) not null default 0,
  total_price numeric(14, 2) not null default 0,
  quantity integer not null check (quantity between 1 and 20),
  payment_method text not null default 'cash'
    check (payment_method in ('cash', 'card_test')),
  payment_status text not null default 'cash_due'
    check (payment_status in ('cash_due', 'test_only')),
  status text not null default 'new'
    check (status in ('new', 'accepted', 'preparing', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  customer_latitude double precision check (customer_latitude between -90 and 90),
  customer_longitude double precision check (customer_longitude between -180 and 180),
  constraint orders_menu_item_id_fkey
    foreign key (menu_item_id)
    references public.menu_items (id)
    on delete cascade
);

alter table public.orders
  add column if not exists customer_latitude double precision
    check (customer_latitude between -90 and 90),
  add column if not exists customer_longitude double precision
    check (customer_longitude between -180 and 180),
  add column if not exists payment_method text not null default 'cash'
    check (payment_method in ('cash', 'card_test')),
  add column if not exists payment_status text not null default 'cash_due'
    check (payment_status in ('cash_due', 'test_only')),
  add column if not exists delivery_distance_km numeric(8, 3) not null default 0,
  add column if not exists delivery_fee numeric(12, 2) not null default 0;

do $$
declare
  foreign_key_name text;
begin
  for foreign_key_name in
    select conname
    from pg_constraint
    where conrelid = 'public.orders'::regclass
      and confrelid = 'public.menu_items'::regclass
      and contype = 'f'
  loop
    execute format('alter table public.orders drop constraint %I', foreign_key_name);
  end loop;
end
$$;

alter table public.orders
  add constraint orders_menu_item_id_fkey
  foreign key (menu_item_id)
  references public.menu_items (id)
  on delete cascade;

alter table public.orders enable row level security;

revoke all on public.orders from anon, authenticated;
grant insert (
  customer_name,
  customer_phone,
  delivery_address,
  menu_item_id,
  quantity,
  payment_method,
  customer_latitude,
  customer_longitude
)
  on public.orders to anon, authenticated;
grant select on public.orders to authenticated;
grant update (status) on public.orders to authenticated;

create or replace function public.set_order_item_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_name text;
  selected_price numeric(12, 2);
  distance_km double precision;
  haversine double precision;
begin
  select name, price
    into selected_name, selected_price
    from public.menu_items
    where id = new.menu_item_id
      and is_available = true;

  if not found then
    raise exception 'Selected menu item is not available';
  end if;

  new.item_name := selected_name;
  new.unit_price := selected_price;
  distance_km := 0;
  if new.customer_latitude is not null and new.customer_longitude is not null then
    haversine :=
      sin(radians(new.customer_latitude - 41.3651378) / 2) ^ 2
      + cos(radians(41.3651378))
      * cos(radians(new.customer_latitude))
      * sin(radians(new.customer_longitude - 60.6049612) / 2) ^ 2;
    distance_km := 6371 * 2 * asin(
      sqrt(least(1::double precision, greatest(0::double precision, haversine)))
    );
  end if;
  new.delivery_distance_km := round(distance_km::numeric, 3);
  new.delivery_fee := round(distance_km::numeric * 5000, 0);
  new.total_price := selected_price * new.quantity + new.delivery_fee;
  if new.payment_method not in ('cash', 'card_test') then
    raise exception 'Invalid payment method';
  end if;
  new.payment_status := case
    when new.payment_method = 'card_test' then 'test_only'
    else 'cash_due'
  end;
  new.status := 'new';
  new.created_at := now();
  return new;
end;
$$;

revoke all on function public.set_order_item_snapshot() from public, anon, authenticated;

drop trigger if exists set_order_item_snapshot on public.orders;
create trigger set_order_item_snapshot
  before insert on public.orders
  for each row
  execute function public.set_order_item_snapshot();

drop policy if exists "Anyone can submit an order" on public.orders;
create policy "Anyone can submit an order"
  on public.orders
  for insert
  to anon, authenticated
  with check (status = 'new');

drop policy if exists "Avesh staff can read orders" on public.orders;
create policy "Avesh staff can read orders"
  on public.orders
  for select
  to authenticated
  using ((select public.is_avesh_staff()));

drop policy if exists "Avesh staff can update order status" on public.orders;
create policy "Avesh staff can update order status"
  on public.orders
  for update
  to authenticated
  using ((select public.is_avesh_staff()))
  with check (
    (select public.is_avesh_staff())
    and status in ('new', 'accepted', 'preparing', 'delivered', 'cancelled')
  );
