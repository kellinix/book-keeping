-- Integration test, not run automatically. Disposable Supabase/Postgres ONLY.
-- SET voiceledger.test_database = 'true'; then run with psql -v ON_ERROR_STOP=1.
-- Requires the baseline schema and V2 migration. All fixtures roll back.
begin;
do $$ begin
 if current_setting('voiceledger.test_database',true) is distinct from 'true' then
  raise exception 'Refusing integration fixtures without explicit disposable-database marker';
 end if;
end; $$;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000000a1','v2-a@example.invalid','{}'),
 ('00000000-0000-4000-8000-0000000000b2','v2-b@example.invalid','{}');
insert into public.transactions(id,user_id,amount,amount_pence,transaction_date,description,type,user_confirmed,last_actor_id) values
 ('10000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000a1',10,1000,'2026-10-09','A fixture','expense',true,'00000000-0000-4000-8000-0000000000a1'),
 ('10000000-0000-4000-8000-0000000000b2','00000000-0000-4000-8000-0000000000b2',20,2000,'2026-10-09','B fixture','income',true,'00000000-0000-4000-8000-0000000000b2');
insert into public.uploads(id,user_id,key) values
 ('20000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000a1','receipts/00000000-0000-4000-8000-0000000000a1/test.pdf');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}',true);
do $$ begin
 if (select count(*) from public.transactions where id in ('10000000-0000-4000-8000-0000000000a1','10000000-0000-4000-8000-0000000000b2')) <> 1 then raise exception 'RLS read isolation failed'; end if;
 update public.transactions set amount_pence=999 where id='10000000-0000-4000-8000-0000000000b2';
 if found then raise exception 'Cross-owner update succeeded'; end if;
 begin
  insert into public.receipts(upload_id,transaction_id) values('20000000-0000-4000-8000-0000000000a1','10000000-0000-4000-8000-0000000000b2');
  raise exception 'Cross-owner receipt link succeeded';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.subscription_entitlements(user_id,plan) values('00000000-0000-4000-8000-0000000000a1','plus');
  raise exception 'Browser granted itself an entitlement';
 exception when insufficient_privilege then null; end;
 begin
  perform public.reserve_usage('00000000-0000-4000-8000-0000000000a1','voice');
  raise exception 'Browser invoked trusted usage function';
 exception when insufficient_privilege then null; end;
 if exists(select 1 from public.hmrc_sandbox_tokens) then raise exception 'Browser can read HMRC credentials'; end if;
end; $$;
reset role;
do $$ declare reversed uuid; again uuid; begin
 reversed := public.reverse_ledger_transaction('10000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000a1','2026-10-09','Fixture reversal');
 again := public.reverse_ledger_transaction('10000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000a1','2026-10-09','Retry');
 if reversed <> again then raise exception 'Reversal is not idempotent'; end if;
 if not exists(select 1 from public.transactions where id=reversed and amount_pence=1000 and type='income' and entry_kind='expense_refund') then raise exception 'Incorrect reversal'; end if;
 begin
  update public.transactions set amount_pence=123 where id=reversed;
  raise exception 'Locked reversal modified';
 exception when raise_exception then
  if sqlerrm <> 'Locked financial record' then raise; end if;
 end;
end; $$;
rollback;
