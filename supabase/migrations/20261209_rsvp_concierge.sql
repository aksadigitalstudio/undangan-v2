-- Private staff workspace. All writes pass through authenticated server routes;
-- browser users cannot grant themselves a role or approve another client's event.
begin;
create table public.concierge_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null, display_name text not null,
  active boolean not null default true,
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create table public.concierge_services (
  invitation_id bigint primary key references public.invitations(id) on delete cascade,
  enabled boolean not null default false,
  consent_at timestamptz, consent_by uuid references auth.users(id), consent_version text,
  ends_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint concierge_requires_consent check (not enabled or (consent_at is not null and consent_by is not null))
);
create table public.concierge_assignments (
  invitation_id bigint not null references public.invitations(id) on delete cascade,
  user_id uuid not null references public.concierge_members(user_id) on delete cascade,
  active boolean not null default true, assigned_by uuid not null references auth.users(id),
  primary key (invitation_id, user_id)
);
alter table public.guests
  add column if not exists concierge_opt_in_at timestamptz,
  add column if not exists concierge_opt_in_note text,
  add column if not exists concierge_do_not_contact boolean not null default false;
create table public.concierge_deliveries (
  id uuid primary key default gen_random_uuid(),
  invitation_id bigint not null references public.invitations(id) on delete cascade,
  guest_id bigint not null references public.guests(id) on delete cascade,
  guest_name text not null, phone text not null,
  template_id text not null check (template_id in ('formal','warm','reminder')),
  message text not null,
  template_variables jsonb not null check (jsonb_typeof(template_variables)='array' and jsonb_array_length(template_variables)=4),
  status text not null default 'prepared' check (status in ('prepared','opened','sent_manual','sending','sent','delivered','read','failed','cancelled','uncertain')),
  provider_message_id text unique,
  opened_by uuid references auth.users(id),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- One active outreach per guest prevents duplicate batches and double sends.
create unique index concierge_one_active_delivery on public.concierge_deliveries(guest_id)
  where status not in ('failed','cancelled');
create unique index concierge_one_phone_per_event on public.concierge_deliveries(invitation_id,phone)
  where status not in ('failed','cancelled');
create index concierge_deliveries_event on public.concierge_deliveries(invitation_id,created_at desc);
create table public.concierge_audit (
  id bigint generated always as identity primary key,
  invitation_id bigint references public.invitations(id) on delete set null,
  actor_id uuid not null references auth.users(id), action text not null,
  details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index concierge_audit_event on public.concierge_audit(invitation_id,created_at desc);
create table public.concierge_inbox (
  provider_message_id text primary key,
  invitation_id bigint references public.invitations(id) on delete set null,
  guest_id bigint references public.guests(id) on delete set null,
  phone text not null, message text not null,
  created_at timestamptz not null default now()
);
create index concierge_inbox_event on public.concierge_inbox(invitation_id,created_at desc);

alter table public.concierge_members enable row level security;
alter table public.concierge_services enable row level security;
alter table public.concierge_assignments enable row level security;
alter table public.concierge_deliveries enable row level security;
alter table public.concierge_audit enable row level security;
alter table public.concierge_inbox enable row level security;
revoke all on public.concierge_members, public.concierge_services, public.concierge_assignments,
  public.concierge_deliveries, public.concierge_audit, public.concierge_inbox from public, anon, authenticated;
grant select, insert, update, delete on public.concierge_members, public.concierge_services,
  public.concierge_assignments, public.concierge_deliveries, public.concierge_audit, public.concierge_inbox to service_role;
grant select, insert, update on public.guests to service_role;
grant usage, select on sequence public.concierge_audit_id_seq to service_role;
do $$
declare v_sequence text:=pg_get_serial_sequence('public.guests','id');
begin
  if v_sequence is not null then
    execute format('grant usage, select on sequence %s to service_role',v_sequence::regclass);
  end if;
end;
$$;

-- Atomic audit + change operations. Only the protected server can execute this
-- function; the server checks the actor's scope before calling it.
create function public.concierge_record_attendance(
  p_invitation_id bigint, p_guest_id bigint, p_actor_id uuid,
  p_status text, p_count integer, p_note text
) returns void language plpgsql security definer set search_path=public as $$
declare v_guest public.guests;
begin
  select * into v_guest from public.guests where id=p_guest_id and invitation_id=p_invitation_id for update;
  if not found then raise exception 'Guest not found'; end if;
  if p_status not in ('attending','declined') or p_status is null then raise exception 'Invalid RSVP status'; end if;
  if p_count is null or (p_status='attending' and (p_count<1 or p_count>least(v_guest.max_guest,10)))
    or (p_status='declined' and p_count<>0) then raise exception 'Invalid attendance count'; end if;
  if length(trim(coalesce(p_note,'')))<5 or length(p_note)>1000 then raise exception 'Confirmation note required'; end if;
  update public.guests set rsvp_status=p_status, confirmed_guest=p_count, responded_at=now()
    where id=p_guest_id;
  update public.concierge_deliveries set status='cancelled',updated_at=now()
    where guest_id=p_guest_id and status in ('prepared','opened');
  insert into public.concierge_audit(invitation_id,actor_id,action,details)
    values(p_invitation_id,p_actor_id,'attendance_recorded',jsonb_build_object(
      'guest_id',p_guest_id,'previous_status',v_guest.rsvp_status,'previous_count',v_guest.confirmed_guest,
      'status',p_status,'count',p_count,'note',p_note));
end;
$$;
revoke all on function public.concierge_record_attendance(bigint,bigint,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.concierge_record_attendance(bigint,bigint,uuid,text,integer,text) to service_role;

create function public.concierge_import_guests(p_invitation_id bigint,p_actor_id uuid,p_rows jsonb)
returns integer language plpgsql security definer set search_path=public as $$
declare v_row jsonb; v_count integer:=0; v_phone text;
begin
  perform pg_advisory_xact_lock(p_invitation_id);
  perform 1 from public.concierge_services where invitation_id=p_invitation_id and enabled and consent_at is not null and (ends_at is null or ends_at>now()) for update;
  if not found then raise exception 'Client consent required'; end if;
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'Invalid import'; end if;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    if length(trim(v_row->>'guest_name')) not between 1 and 160
      or (v_row->>'phone') !~ '^[1-9][0-9]{7,14}$'
      or (v_row->>'max_guest')::integer not between 1 and 10 then raise exception 'Invalid guest'; end if;
    v_phone:=v_row->>'phone';
    if not exists(select 1 from public.guests where invitation_id=p_invitation_id and
      case when regexp_replace(coalesce(phone,''),'[^0-9]','','g') like '08%'
        then '62'||substr(regexp_replace(phone,'[^0-9]','','g'),2)
        else regexp_replace(coalesce(phone,''),'[^0-9]','','g') end=v_phone) then
      insert into public.guests(invitation_id,guest_name,phone,max_guest,slug)
        values(p_invitation_id,v_row->>'guest_name',v_phone,(v_row->>'max_guest')::integer,'guest-'||gen_random_uuid()::text);
      v_count:=v_count+1;
    end if;
  end loop;
  insert into public.concierge_audit(invitation_id,actor_id,action,details)
    values(p_invitation_id,p_actor_id,'guests_imported',jsonb_build_object('count',v_count));
  return v_count;
end;
$$;
revoke all on function public.concierge_import_guests(bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.concierge_import_guests(bigint,uuid,jsonb) to service_role;

create function public.concierge_prepare_deliveries(p_invitation_id bigint,p_actor_id uuid,p_rows jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare v_row jsonb; v_guest public.guests;
begin
  perform pg_advisory_xact_lock(p_invitation_id);
  perform 1 from public.concierge_services where invitation_id=p_invitation_id and enabled and consent_at is not null and (ends_at is null or ends_at>now()) for update;
  if not found then raise exception 'Client consent required'; end if;
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 100 then raise exception 'Invalid recipients'; end if;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    select * into v_guest from public.guests where invitation_id=p_invitation_id and id=(v_row->>'guest_id')::bigint for update;
    if not found then raise exception 'Guest unavailable'; end if;
    if v_guest.rsvp_status<>'pending' or v_guest.concierge_do_not_contact or v_guest.concierge_opt_in_at is null then raise exception 'Guest ineligible'; end if;
    insert into public.concierge_deliveries(invitation_id,guest_id,guest_name,phone,template_id,message,template_variables,created_by)
      values(p_invitation_id,v_guest.id,v_guest.guest_name,v_row->>'phone',v_row->>'template_id',v_row->>'message',v_row->'template_variables',p_actor_id);
  end loop;
  insert into public.concierge_audit(invitation_id,actor_id,action,details)
    values(p_invitation_id,p_actor_id,'messages_prepared',jsonb_build_object('count',jsonb_array_length(p_rows)));
end;
$$;
revoke all on function public.concierge_prepare_deliveries(bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.concierge_prepare_deliveries(bigint,uuid,jsonb) to service_role;

create function public.concierge_stop_contact(p_phone text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if p_phone !~ '^[1-9][0-9]{7,14}$' then raise exception 'Invalid phone'; end if;
  update public.guests set concierge_do_not_contact=true,concierge_opt_in_at=null,concierge_opt_in_note=null
  where case when regexp_replace(coalesce(phone,''),'[^0-9]','','g') like '08%'
    then '62'||substr(regexp_replace(phone,'[^0-9]','','g'),2)
    else regexp_replace(coalesce(phone,''),'[^0-9]','','g') end=p_phone;
  update public.concierge_deliveries set status='cancelled',updated_at=now()
    where phone=p_phone and status in ('prepared','opened');
end;
$$;
revoke all on function public.concierge_stop_contact(text) from public,anon,authenticated;
grant execute on function public.concierge_stop_contact(text) to service_role;
commit;
