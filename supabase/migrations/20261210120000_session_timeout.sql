-- R35 (#426): sign people out after inactivity. Members after 24 hours, staff after 30 minutes,
-- with no hard limit. The apps report activity with touch_session(); the access token hook
-- refuses to renew a session idle past its limit, so a closed app cannot come back after it.

create table private.session_activity (
  session_id uuid primary key references auth.sessions (id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table private.session_activity enable row level security;

create function private.idle_limit(status text) returns interval
language sql immutable set search_path = '' as $$
  select case when status in ('staff', 'inactive_staff') then interval '30 minutes' else interval '24 hours' end;
$$;

-- The last sign of life: a reported activity, else the last renewal, else the sign-in.
create function private.session_idle(sid uuid, status text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select now() - greatest(
             a.last_seen,
             s.refreshed_at at time zone 'UTC',
             s.created_at
           ) > private.idle_limit(status)
    from auth.sessions s
    left join private.session_activity a on a.session_id = s.id
    where s.id = sid
  ), false);
$$;

revoke all on function private.idle_limit(text), private.session_idle(uuid, text) from public, anon, authenticated;

create or replace function private.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := event -> 'claims';
  uid uuid := (event ->> 'user_id')::uuid;
  sid uuid := nullif(claims ->> 'session_id', '')::uuid;
  status text := private.account_status(uid);
  oauth boolean := status not in ('staff', 'inactive_staff')
    and exists (select 1 from jsonb_array_elements(coalesce(claims -> 'amr', '[]'::jsonb)) a
                where a ->> 'method' = 'oauth');
begin
  if sid is not null and private.session_idle(sid, status) then
    return jsonb_build_object('error', jsonb_build_object('http_code', 401, 'message', 'session_idle'));
  end if;
  claims := claims
    || jsonb_build_object(
      'otp_verified', oauth or exists (select 1 from private.mfa_sessions v where v.session_id = sid),
      'user_status', status
    );
  return jsonb_set(event, '{claims}', claims);
end $$;

create function access.touch_session() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  sid uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if me is null or sid is null
     or not exists (select 1 from auth.sessions s where s.id = sid and s.user_id = me) then
    return 'not_found';
  end if;
  if private.session_idle(sid, private.account_status(me)) then
    return 'idle';
  end if;
  insert into private.session_activity (session_id, last_seen) values (sid, now())
  on conflict (session_id) do update set last_seen = excluded.last_seen;
  return 'ok';
end $$;

revoke all on function access.touch_session() from public, anon;
grant execute on function access.touch_session() to authenticated;

create function public.touch_session() returns text
language sql volatile security invoker set search_path = '' as $$ select access.touch_session(); $$;
revoke all on function public.touch_session() from public, anon;
grant execute on function public.touch_session() to authenticated;
