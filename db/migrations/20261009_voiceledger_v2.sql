-- Review/apply explicitly to a staging snapshot first. No existing records are deleted or approved.
begin;
create table if not exists public.workspace_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 work_type text check (work_type in ('sole_trader','freelancer','landlord')),
 business_name text check (length(business_name) <= 200),
 activity text check (length(activity) <= 500),
 vat_registered boolean,
 bookkeeping_basis text default 'cash' check (bookkeeping_basis in ('cash','traditional','unsure')),
 capture_method text check (capture_method in ('voice','receipt','spreadsheet','manual','bank')),
 mtd_interest boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.workspace_preferences enable row level security;
create policy preferences_owner on public.workspace_preferences for all to authenticated
 using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.uploads add column if not exists sha256 text;
create unique index if not exists uploads_content_hash on public.uploads(user_id,sha256) where sha256 is not null;
alter table public.transactions add constraint ledger_positive_minor_units check (amount_pence > 0) not valid;
alter table public.transactions add constraint ledger_currency_code check (currency ~ '^[A-Z]{3}$') not valid;
alter table public.transactions add column if not exists last_actor_id uuid references auth.users(id);
alter table public.transactions add column if not exists reversal_of_id uuid references public.transactions(id);
create unique index if not exists ledger_single_reversal on public.transactions(reversal_of_id) where reversal_of_id is not null;
alter table public.transactions add column if not exists adjustment_reason text check (length(adjustment_reason) <= 500);
alter table public.transactions add column if not exists entry_kind text not null default 'standard'
 check (entry_kind in ('standard','transfer','owner_contribution','owner_withdrawal','personal','expense_refund','income_refund'));
alter table public.transactions add column if not exists business_use_percent integer not null default 100 check (business_use_percent between 0 and 100);
alter table public.transactions add column if not exists reconciled_at timestamptz;
alter table public.transactions add column if not exists source_upload_id uuid references public.uploads(id);
alter table public.transactions add column if not exists source_row_reference text;
alter table public.transactions add column if not exists source_values jsonb;
alter table public.transactions add column if not exists creation_key uuid;
create unique index if not exists transactions_creation_key on public.transactions(user_id, creation_key) where creation_key is not null;
create unique index if not exists transactions_source_row on public.transactions(user_id, source_upload_id, source_row_reference) where source_upload_id is not null;

create table if not exists public.ledger_events (
 id uuid primary key default gen_random_uuid(), transaction_id uuid not null references public.transactions(id),
 owner_id uuid not null, actor_id uuid, happened_at timestamptz not null default now(),
 operation text not null, previous_values jsonb, new_values jsonb
);
alter table public.ledger_events enable row level security;
create policy ledger_events_read on public.ledger_events for select to authenticated using (owner_id = auth.uid());
create or replace function public.capture_ledger_event() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
 insert into public.ledger_events(transaction_id, owner_id, actor_id, operation, previous_values, new_values)
 values(new.id, new.user_id, coalesce(auth.uid(), new.last_actor_id), TG_OP, case when TG_OP = 'UPDATE' then to_jsonb(old) else null end, to_jsonb(new));
 return new;
end; $$;
drop trigger if exists ledger_event on public.transactions;
create trigger ledger_event after insert or update on public.transactions for each row execute function public.capture_ledger_event();
alter function public.log_transaction_changes() set search_path = pg_catalog, public;

-- Reject cross-owner links even when the caller is a service-role API.
create or replace function public.validate_ledger_links() returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
 if TG_OP = 'UPDATE' and old.is_locked then raise exception 'Locked financial record'; end if;
 if new.period_id is not null and not exists(select 1 from public.tax_periods p join public.income_sources s on s.id=p.income_source_id where p.id=new.period_id and s.user_id=new.user_id and (new.income_source_id is null or s.id=new.income_source_id)) then raise exception 'Invalid tax period'; end if;
 if new.business_id is not null and not exists(select 1 from public.businesses b where b.id = new.business_id and b.owner_id = new.user_id) then raise exception 'Invalid business'; end if;
 if new.bank_account_id is not null and not exists(select 1 from public.bank_accounts b where b.id = new.bank_account_id and b.user_id = new.user_id) then raise exception 'Invalid bank account'; end if;
 if new.income_source_id is not null and not exists(select 1 from public.income_sources s where s.id = new.income_source_id and s.user_id = new.user_id) then raise exception 'Invalid income source'; end if;
 if new.source_upload_id is not null and not exists(select 1 from public.uploads u where u.id = new.source_upload_id and u.user_id = new.user_id) then raise exception 'Invalid upload'; end if;
 return new;
end; $$;
drop trigger if exists ledger_links on public.transactions;
create trigger ledger_links before insert or update on public.transactions for each row execute function public.validate_ledger_links();
drop policy if exists transactions_owner_delete on public.transactions;
alter table public.uploads add constraint uploads_owner_path check (key is null or split_part(key,'/',2)=user_id::text) not valid;
drop policy if exists receipts_owner on public.receipts;
create policy receipts_owner on public.receipts for all to authenticated using (
 exists(select 1 from public.uploads u where u.id = upload_id and u.user_id = auth.uid())
) with check (
 exists(select 1 from public.uploads u where u.id = upload_id and u.user_id = auth.uid()) and
 (transaction_id is null or exists(select 1 from public.transactions t where t.id = transaction_id and t.user_id = auth.uid()))
);

create table if not exists public.subscription_entitlements (
 user_id uuid primary key references auth.users(id) on delete cascade,
 plan text not null default 'free' check (plan in ('free','plus')),
 status text not null default 'active' check (status in ('active','past_due','cancelled')),
 valid_until timestamptz
);
alter table public.subscription_entitlements enable row level security;
create policy entitlements_read on public.subscription_entitlements for select to authenticated using (user_id = auth.uid());
create table if not exists public.usage_limits (
 plan text not null, feature text not null, monthly_limit integer not null check (monthly_limit >= 0),
 primary key(plan,feature)
);
alter table public.usage_limits enable row level security;
insert into public.usage_limits values
 ('free','voice',30),('free','extraction',30),('free','ocr',10),('free','categorize',30),('free','import',5),
 ('plus','voice',500),('plus','extraction',500),('plus','ocr',200),('plus','categorize',1000),('plus','import',100)
 on conflict do nothing;
create table if not exists public.usage_counters (
 user_id uuid not null references auth.users(id) on delete cascade, month date not null, feature text not null,
 requests integer not null default 0, primary key(user_id,month,feature)
);
alter table public.usage_counters enable row level security;
create policy usage_read on public.usage_counters for select to authenticated using (user_id = auth.uid());
create table if not exists public.provider_usage (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 feature text not null, happened_at timestamptz default now(), tokens bigint, audio_seconds numeric,
 estimated_cost_gbp numeric, status text not null default 'reserved'
);
alter table public.provider_usage enable row level security;
create policy provider_usage_read on public.provider_usage for select to authenticated using (user_id = auth.uid());
create or replace function public.reserve_usage(p_user_id uuid, p_feature text) returns boolean
 language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_plan text := 'free'; v_limit integer; v_count integer; v_month date := date_trunc('month', now() at time zone 'UTC')::date;
begin
 -- All callers must be trusted server code; revoked below for browser roles.
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
 if (select count(*) from public.provider_usage where user_id = p_user_id and status = 'reserved' and happened_at > now() - interval '1 minute') >= 10 then return false; end if;
 select plan into v_plan from public.subscription_entitlements where user_id = p_user_id and status = 'active' and (valid_until is null or valid_until > now());
 v_plan := coalesce(v_plan, 'free');
 select monthly_limit into v_limit from public.usage_limits where plan = v_plan and feature = p_feature;
 if v_limit is null then return false; end if;
 insert into public.usage_counters(user_id,month,feature) values(p_user_id,v_month,p_feature) on conflict do nothing;
 select requests into v_count from public.usage_counters where user_id = p_user_id and month = v_month and feature = p_feature for update;
 if v_count >= v_limit then return false; end if;
 update public.usage_counters set requests = requests + 1 where user_id = p_user_id and month = v_month and feature = p_feature;
 insert into public.provider_usage(user_id,feature) values(p_user_id,p_feature);
 return true;
end; $$;
revoke all on function public.reserve_usage(uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_usage(uuid,text) to service_role;

-- Supabase Storage bucket stays private. Existing policies must be inspected in staging;
-- permissive policies installed outside this repository must be removed separately.
update storage.buckets set public = false where id = 'uploads';
create policy vl_uploads_read on storage.objects for select to authenticated using
 (bucket_id = 'uploads' and (storage.foldername(name))[2] = auth.uid()::text);
create policy vl_uploads_insert on storage.objects for insert to authenticated with check
 (bucket_id = 'uploads' and (storage.foldername(name))[2] = auth.uid()::text);
create policy vl_uploads_delete on storage.objects for delete to authenticated using
 (bucket_id = 'uploads' and (storage.foldername(name))[2] = auth.uid()::text);
create table if not exists public.hmrc_sandbox_states (
 state_hash text primary key, user_id uuid not null references auth.users(id) on delete cascade,
 verifier text not null, expires_at timestamptz not null
);
create table if not exists public.hmrc_sandbox_tokens (
 user_id uuid primary key references auth.users(id) on delete cascade,
 access_token text not null, refresh_token text not null, expires_at timestamptz not null,
 refresh_lease timestamptz
);
alter table public.hmrc_sandbox_states enable row level security;
alter table public.hmrc_sandbox_tokens enable row level security;
-- No browser policies: encrypted tokens/state are accessible only to server service role.
create or replace function public.reverse_ledger_transaction(p_id uuid,p_user uuid,p_date date,p_reason text) returns uuid
 language plpgsql security definer set search_path = pg_catalog, public as $$
declare original public.transactions%rowtype; result_id uuid; next_kind text;
begin
 select * into original from public.transactions where id=p_id and user_id=p_user for update;
 if not found then raise exception 'Record unavailable'; end if;
 select id into result_id from public.transactions where reversal_of_id=p_id and user_id=p_user;
 if found then return result_id; end if;
 if original.user_confirmed is false or original.is_locked or original.excluded_from_reports or length(trim(p_reason))=0 or length(p_reason)>500 or p_date is null then raise exception 'Invalid reversal'; end if;
 next_kind := case
 when original.entry_kind='transfer' or original.category in ('Transfer','Director Loan') then 'transfer'
 when original.entry_kind='owner_contribution' then 'owner_withdrawal'
 when original.entry_kind='owner_withdrawal' then 'owner_contribution'
 when original.type='income' then 'income_refund' else 'expense_refund' end;
 insert into public.transactions(user_id,business_id,transaction_date,amount,amount_pence,currency,type,description,category,source,is_business,tax_deductible,user_confirmed,suggested_by_ai,is_locked,entry_kind,business_use_percent,reversal_of_id,adjustment_reason,last_actor_id,income_source_id)
 values(p_user,original.business_id,p_date,original.amount_pence::numeric/100,original.amount_pence,original.currency,case when original.type='income' then 'expense' else 'income' end,'Reversal: '||left(original.description,480),original.category,'manual',original.is_business,original.tax_deductible,true,false,true,next_kind,original.business_use_percent,p_id,p_reason,p_user,original.income_source_id)
 returning id into result_id;
 update public.transactions set is_locked=true,last_actor_id=p_user,adjustment_reason=p_reason where id=p_id;
 return result_id;
end; $$;
revoke all on function public.reverse_ledger_transaction(uuid,uuid,date,text) from public,anon,authenticated;
grant execute on function public.reverse_ledger_transaction(uuid,uuid,date,text) to service_role;
create or replace function public.save_workspace_setup(p_user uuid,p_values jsonb) returns void
 language plpgsql security definer set search_path = pg_catalog, public as $$
declare business_uuid uuid;
begin
 insert into public.workspace_preferences(user_id,work_type,business_name,activity,vat_registered,bookkeeping_basis,capture_method,mtd_interest,updated_at)
 values(p_user,p_values->>'work_type',p_values->>'business_name',p_values->>'activity',(p_values->>'vat_registered')::boolean,p_values->>'bookkeeping_basis',p_values->>'capture_method',(p_values->>'mtd_interest')::boolean,now())
 on conflict(user_id) do update set work_type=excluded.work_type,business_name=excluded.business_name,activity=excluded.activity,vat_registered=excluded.vat_registered,bookkeeping_basis=excluded.bookkeeping_basis,capture_method=excluded.capture_method,mtd_interest=excluded.mtd_interest,updated_at=now();
 select id into business_uuid from public.businesses where owner_id=p_user order by created_at limit 1;
 if found then update public.businesses set name=coalesce(nullif(p_values->>'business_name',''),'My Business'),business_type=p_values->>'work_type' where id=business_uuid;
 else insert into public.businesses(owner_id,name,business_type,base_currency) values(p_user,coalesce(nullif(p_values->>'business_name',''),'My Business'),p_values->>'work_type','GBP'); end if;
end; $$;
revoke all on function public.save_workspace_setup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_workspace_setup(uuid,jsonb) to service_role;
commit;
