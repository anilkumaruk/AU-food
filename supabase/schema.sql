-- AU Food production schema for PostgreSQL / Supabase.
-- The prototype runs on a local data store with the same shape (src/lib/types.ts).
-- Apply this when moving to Supabase. Money is stored in whole rupees unless named *_paise.

create type user_role as enum ('student','faculty','canteen_admin','kitchen','counter','super_admin');
create type order_status as enum ('payment_pending','placed','accepted','preparing','ready','collected','rejected','cancelled','refund_pending','refunded');
create type payment_status as enum ('created','captured','failed','refunded');
create type refund_status as enum ('pending','processed');
create type collect_method as enum ('qr','token');

-- ---------------------------------------------------------------- people

create table users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  role user_role not null default 'student',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table profiles (
  user_id uuid primary key references users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text,
  department text,
  fcm_token text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- canteens and menus

create table canteens (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tagline text not null default '',
  image_url text,
  token_prefix text not null unique check (token_prefix ~ '^[A-Z]$'),
  open_time time not null,
  close_time time not null,
  prep_minutes int not null default 10 check (prep_minutes between 1 and 120),
  paused boolean not null default false,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  check (open_time < close_time)
);

create table canteen_staff (
  user_id uuid primary key references users (id) on delete cascade,
  canteen_id uuid not null references canteens (id) on delete restrict
);
create index canteen_staff_canteen_idx on canteen_staff (canteen_id);

create table food_categories (
  id uuid primary key default gen_random_uuid(),
  canteen_id uuid not null references canteens (id) on delete cascade,
  name text not null,
  sort int not null default 0,
  unique (canteen_id, name)
);

create table food_items (
  id uuid primary key default gen_random_uuid(),
  canteen_id uuid not null references canteens (id) on delete cascade,
  category_id uuid not null references food_categories (id) on delete restrict,
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '',
  price int not null check (price between 1 and 5000),
  image_url text,
  is_veg boolean not null default true,
  enabled boolean not null default true,
  sold_out boolean not null default false,
  allow_instructions boolean not null default true,
  sold_count int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index food_items_menu_idx on food_items (canteen_id, category_id) where deleted_at is null;

-- One row per option; options sharing group_name form a group such as "Spice level".
create table food_customizations (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references food_items (id) on delete cascade,
  group_name text not null,
  option_name text not null,
  price_delta int not null default 0 check (price_delta >= 0),
  required boolean not null default false,
  multi boolean not null default false,
  unique (item_id, group_name, option_name)
);

create table favourites (
  user_id uuid not null references users (id) on delete cascade,
  item_id uuid not null references food_items (id) on delete cascade,
  primary key (user_id, item_id)
);

-- ---------------------------------------------------------------- carts

-- The primary key enforces one cart per customer, and so one canteen per cart.
create table carts (
  user_id uuid primary key references users (id) on delete cascade,
  canteen_id uuid not null references canteens (id) on delete cascade,
  updated_at timestamptz not null default now()
);

create table cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references carts (user_id) on delete cascade,
  item_id uuid not null references food_items (id) on delete cascade,
  qty int not null check (qty between 1 and 20),
  option_ids uuid[] not null default '{}',
  instructions text check (char_length(instructions) <= 200)
);
create index cart_items_user_idx on cart_items (user_id);

-- ---------------------------------------------------------------- orders

create table orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  canteen_id uuid not null references canteens (id) on delete restrict,
  customer_id uuid not null references users (id) on delete restrict,
  status order_status not null default 'payment_pending',
  subtotal int not null check (subtotal >= 0),
  convenience_fee int not null check (convenience_fee >= 0),
  total int not null,
  business_date date not null,
  pickup_at timestamptz not null,
  prep_minutes int not null,
  placed_at timestamptz,
  ready_at timestamptz,
  collected_at timestamptz,
  collected_by uuid references users (id),
  collect_method collect_method,
  reject_reason text,
  cancel_reason text,
  created_at timestamptz not null default now(),
  check (total = subtotal + convenience_fee),
  -- A collected order must say who handed it over and when.
  check (status <> 'collected' or (collected_at is not null and collected_by is not null))
);
create index orders_board_idx on orders (canteen_id, business_date, status);
create index orders_customer_idx on orders (customer_id, created_at desc);

-- Prices are copied here so later menu changes never rewrite history.
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  item_id uuid references food_items (id) on delete set null,
  item_name text not null,
  is_veg boolean not null,
  unit_price int not null check (unit_price >= 0),
  qty int not null check (qty between 1 and 20),
  options jsonb not null default '[]',
  instructions text,
  line_total int not null,
  check (line_total = unit_price * qty)
);
create index order_items_order_idx on order_items (order_id);

create table order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references orders (id) on delete cascade,
  status order_status not null,
  actor_id uuid references users (id),
  note text,
  at timestamptz not null default now()
);
create index order_events_order_idx on order_events (order_id, at);

-- Token uniqueness is per canteen per day; the QR signature is the secure pickup credential.
create table pickup_tokens (
  order_id uuid primary key references orders (id) on delete cascade,
  canteen_id uuid not null references canteens (id),
  business_date date not null,
  token text not null,
  qr_signature text not null,
  unique (canteen_id, business_date, token)
);

create table token_counters (
  canteen_id uuid not null references canteens (id) on delete cascade,
  business_date date not null,
  last_seq int not null default 100,
  primary key (canteen_id, business_date)
);

-- ---------------------------------------------------------------- money

create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete restrict,
  gateway_order_id text not null unique,
  gateway_payment_id text unique,
  amount_paise int not null check (amount_paise > 0),
  status payment_status not null default 'created',
  method text,
  failure_reason text,
  captured_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_order_idx on payments (order_id);
-- At most one successful payment per order, whatever the gateway sends.
create unique index payments_one_capture_idx on payments (order_id) where status in ('captured','refunded');

-- Replay protection: inserting an event ID a second time fails.
create table webhook_events (
  event_id text primary key,
  received_at timestamptz not null default now()
);

create table refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders (id) on delete restrict,
  payment_id uuid not null references payments (id) on delete restrict,
  gateway_refund_id text unique,
  amount int not null check (amount > 0),
  status refund_status not null default 'pending',
  reason text not null,
  processed_by uuid references users (id),
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- engagement and operations

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  order_id uuid references orders (id) on delete cascade,
  title text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders (id) on delete cascade,
  canteen_id uuid not null references canteens (id) on delete cascade,
  customer_id uuid not null references users (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 300),
  created_at timestamptz not null default now()
);
create index reviews_canteen_idx on reviews (canteen_id);

create table complaints (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders (id) on delete set null,
  canteen_id uuid references canteens (id) on delete set null,
  customer_id uuid not null references users (id) on delete cascade,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','resolved')),
  resolution text,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create table platform_settings (
  id boolean primary key default true check (id),
  convenience_fee int not null default 5 check (convenience_fee >= 0),
  payment_window_minutes int not null default 10 check (payment_window_minutes between 2 and 60),
  platform_open boolean not null default true
);
insert into platform_settings default values;

create table audit_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references users (id) on delete set null,
  actor_name text not null,
  action text not null,
  entity text not null,
  entity_id text,
  canteen_id uuid references canteens (id) on delete set null,
  detail text
);
create index audit_logs_at_idx on audit_logs (at desc);

-- ---------------------------------------------------------------- what the public token screen may read

-- Contains tokens and statuses only, so the TV can subscribe without a login.
create view public_token_board with (security_barrier = true) as
  select t.canteen_id, c.slug, t.token, o.status, o.ready_at
  from pickup_tokens t
  join orders o on o.id = t.order_id
  join canteens c on c.id = t.canteen_id
  where t.business_date = (now() at time zone 'Asia/Kolkata')::date
    and o.status in ('placed','accepted','preparing','ready');
grant select on public_token_board to anon, authenticated;

-- ---------------------------------------------------------------- row level security

create or replace function auth_role() returns user_role
  language sql stable security definer set search_path = public as
  $$ select role from users where id = auth.uid() and active $$;

create or replace function auth_canteen() returns uuid
  language sql stable security definer set search_path = public as
  $$ select canteen_id from canteen_staff where user_id = auth.uid() $$;

create or replace function is_super() returns boolean
  language sql stable as $$ select coalesce(auth_role() = 'super_admin', false) $$;

do $$
declare t text;
begin
  foreach t in array array['users','profiles','canteens','canteen_staff','food_categories','food_items','food_customizations','favourites','carts','cart_items','orders','order_items','order_events','pickup_tokens','token_counters','payments','webhook_events','refunds','notifications','reviews','complaints','platform_settings','audit_logs']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Writes that move money or order state deliberately have no client policy: they go through
-- server routes using the service role, which applies the state machine and audit logging.

create policy users_self on users for select using (id = auth.uid() or is_super());
create policy users_super on users for update using (is_super());
create policy profiles_self on profiles for select using (user_id = auth.uid() or is_super());
create policy profiles_update on profiles for update using (user_id = auth.uid());

create policy canteens_read on canteens for select using (not suspended or is_super() or id = auth_canteen());
create policy canteens_admin on canteens for update
  using ((auth_role() = 'canteen_admin' and id = auth_canteen()) or is_super())
  with check ((auth_role() = 'canteen_admin' and id = auth_canteen()) or is_super());
create policy staff_read on canteen_staff for select using (user_id = auth.uid() or is_super());

create policy categories_read on food_categories for select using (true);
create policy categories_admin on food_categories for all
  using (auth_role() = 'canteen_admin' and canteen_id = auth_canteen())
  with check (auth_role() = 'canteen_admin' and canteen_id = auth_canteen());

create policy items_read on food_items for select using (deleted_at is null or canteen_id = auth_canteen() or is_super());
create policy items_admin on food_items for all
  using (auth_role() = 'canteen_admin' and canteen_id = auth_canteen())
  with check (auth_role() = 'canteen_admin' and canteen_id = auth_canteen());

create policy custom_read on food_customizations for select using (true);
create policy custom_admin on food_customizations for all
  using (auth_role() = 'canteen_admin' and exists (select 1 from food_items i where i.id = item_id and i.canteen_id = auth_canteen()))
  with check (auth_role() = 'canteen_admin' and exists (select 1 from food_items i where i.id = item_id and i.canteen_id = auth_canteen()));

create policy favourites_own on favourites for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy carts_own on carts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_items_own on cart_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Staff see their own canteen's paid orders only. Unpaid checkouts stay private to the customer.
create policy orders_read on orders for select using (
  customer_id = auth.uid() or is_super() or (canteen_id = auth_canteen() and status <> 'payment_pending')
);
create policy order_items_read on order_items for select using (exists (select 1 from orders o where o.id = order_id));
create policy order_events_read on order_events for select using (exists (select 1 from orders o where o.id = order_id));
create policy tokens_read on pickup_tokens for select using (exists (select 1 from orders o where o.id = order_id));

create policy payments_read on payments for select using (
  is_super() or exists (select 1 from orders o where o.id = order_id and o.customer_id = auth.uid())
  or (auth_role() = 'canteen_admin' and exists (select 1 from orders o where o.id = order_id and o.canteen_id = auth_canteen()))
);
create policy refunds_read on refunds for select using (
  is_super() or exists (select 1 from orders o where o.id = order_id and (o.customer_id = auth.uid() or (auth_role() = 'canteen_admin' and o.canteen_id = auth_canteen())))
);

create policy notifications_own on notifications for select using (user_id = auth.uid());
create policy notifications_mark on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy reviews_read on reviews for select using (true);
create policy reviews_create on reviews for insert with check (
  customer_id = auth.uid() and exists (select 1 from orders o where o.id = order_id and o.customer_id = auth.uid() and o.status = 'collected')
);
create policy complaints_read on complaints for select using (customer_id = auth.uid() or is_super());
create policy complaints_create on complaints for insert with check (customer_id = auth.uid());
create policy complaints_super on complaints for update using (is_super());

create policy settings_read on platform_settings for select using (true);
create policy settings_super on platform_settings for update using (is_super());
create policy audit_read on audit_logs for select using (is_super() or (auth_role() = 'canteen_admin' and canteen_id = auth_canteen()));

-- ---------------------------------------------------------------- realtime

-- Run in Supabase: alter publication supabase_realtime add table orders, notifications, canteens;
