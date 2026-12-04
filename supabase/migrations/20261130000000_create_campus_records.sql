create table if not exists public.campus_records (
  collection text not null check (
    collection in (
      'users', 'departments', 'venues', 'lateRecords', 'bookings',
      'gatePasses', 'events', 'registrations', 'complaints',
      'notifications', 'auditLogs', 'usedTokens', 'settings',
      'announcements', 'messages', 'leaveRequests', 'escalations',
      'securityReports', 'responsibilities'
    )
  ),
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

create table if not exists public.campus_access (
  email text primary key,
  campus_user_id text not null unique,
  role text not null,
  department_id text,
  enabled boolean not null default true
);

create table if not exists public.campus_meta (
  id boolean primary key default true check (id),
  is_bootstrapped boolean not null default false
);

alter table public.campus_records
  drop constraint if exists campus_records_collection_check;
alter table public.campus_records
  add constraint campus_records_collection_check check (
    collection in (
      'users', 'departments', 'venues', 'lateRecords', 'bookings',
      'gatePasses', 'events', 'registrations', 'complaints',
      'notifications', 'auditLogs', 'usedTokens', 'settings',
      'announcements', 'messages', 'leaveRequests', 'escalations',
      'securityReports', 'responsibilities'
    )
  );

insert into public.campus_meta (id, is_bootstrapped)
values (true, false)
on conflict (id) do nothing;

insert into public.campus_access (email, campus_user_id, role, department_id) values
  ('superadmin@campus.edu', 'u-admin', 'Super Admin', 'dep-cse'),
  ('admin@campus.edu', 'u-campus', 'Campus Administrator', 'dep-cse'),
  ('hod.cse@campus.edu', 'u-hod-cse', 'HOD', 'dep-cse'),
  ('hod.ece@campus.edu', 'u-hod-ece', 'HOD', 'dep-ece'),
  ('hod.mech@campus.edu', 'u-hod-mech', 'HOD', 'dep-mech'),
  ('hod.civil@campus.edu', 'u-hod-civil', 'HOD', 'dep-civil'),
  ('faculty@campus.edu', 'u-faculty', 'Faculty/Staff', 'dep-ece'),
  ('student@campus.edu', 'u-student', 'Student', 'dep-cse'),
  ('security@campus.edu', 'u-security', 'Security Personnel', 'dep-civil'),
  ('maintenance@campus.edu', 'u-maint', 'Maintenance Staff', 'dep-civil'),
  ('coordinator@campus.edu', 'u-coordinator', 'Event Coordinator', 'dep-cse')
on conflict (email) do update set
  campus_user_id = excluded.campus_user_id,
  role = excluded.role,
  department_id = excluded.department_id,
  enabled = true;

insert into public.campus_access (email, campus_user_id, role, department_id)
select
  'student' || lpad(n::text, 2, '0') || '@campus.edu',
  'stu-' || lpad(n::text, 3, '0'),
  'Student',
  (array['dep-cse', 'dep-ece', 'dep-mech', 'dep-civil'])[((n - 1) % 4) + 1]
from generate_series(1, 24) as n
on conflict (email) do update set
  campus_user_id = excluded.campus_user_id,
  role = excluded.role,
  department_id = excluded.department_id,
  enabled = coalesce(excluded.enabled, true);

create unique index if not exists campus_registration_event_student_unique
  on public.campus_records ((data ->> 'eventId'), (data ->> 'studentId'))
  where collection = 'registrations';

alter table public.campus_records enable row level security;
alter table public.campus_access enable row level security;
alter table public.campus_meta enable row level security;

create or replace function public.current_campus_access()
returns table (campus_user_id text, role text, department_id text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select a.campus_user_id, a.role, a.department_id
  from public.campus_access a
  where a.enabled and lower(a.email) = lower(auth.jwt() ->> 'email')
  limit 1
$$;

create or replace function public.is_campus_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.current_campus_access() a
    where a.role = 'Super Admin'
  )
$$;

create or replace function public.can_read_campus_record(p_collection text, p_id text, p_data jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
begin
  select * into a from public.current_campus_access();
  if a.role is null then return false; end if;
  if a.role = 'Super Admin' then return true; end if;
  if a.role = 'Campus Administrator' and p_collection in (
    'users', 'venues', 'lateRecords', 'bookings',
    'gatePasses', 'events', 'registrations', 'complaints',
    'announcements', 'messages', 'leaveRequests', 'escalations',
    'securityReports', 'responsibilities'
  ) then return true; end if;

  case p_collection
    when 'users' then
      if a.role = 'HOD' then
        return exists (
          select 1 from public.campus_access ca
          where ca.campus_user_id = p_id and ca.department_id = a.department_id
        ) or exists (
          select 1 from public.campus_access ca
          where ca.campus_user_id = p_id and ca.role in ('Campus Administrator', 'Super Admin')
        );
      end if;
      if a.role in ('Faculty/Staff', 'Student', 'Event Coordinator') then
        return p_id = a.campus_user_id or exists (
          select 1 from public.campus_access ca
          where ca.campus_user_id = p_id and ca.enabled
            and (ca.role = 'Campus Administrator'
              or ca.role = 'HOD' and ca.department_id = a.department_id)
        ) or a.role = 'Event Coordinator' and exists (
          select 1 from public.campus_records e
          join public.campus_records r on r.collection = 'registrations'
            and r.data ->> 'eventId' = e.id
          where e.collection = 'events'
            and e.data ->> 'coordinatorId' = a.campus_user_id
            and r.data ->> 'studentId' = p_id
        );
      end if;
      if a.role = 'Security Personnel' then
        return p_id = a.campus_user_id or exists (
          select 1 from public.campus_access ca
          where ca.campus_user_id = p_id and ca.role in ('Campus Administrator', 'Super Admin')
        ) or exists (
          select 1 from public.campus_records r
          where r.collection = 'gatePasses'
            and r.data ->> 'studentId' = p_id
            and r.data ->> 'status' in ('approved', 'out', 'completed')
        );
      end if;
      if a.role = 'Maintenance Staff' then
        return p_id = a.campus_user_id or exists (
          select 1 from public.campus_access ca
          where ca.campus_user_id = p_id and ca.role in ('Campus Administrator', 'Super Admin')
        ) or exists (
          select 1 from public.campus_records c
          where c.collection = 'complaints' and c.data ->> 'assignedTo' = a.campus_user_id
            and c.data ->> 'raisedBy' = p_id
        );
      end if;
      return false;
    when 'departments' then return p_id = a.department_id;
    when 'venues' then return a.role in (
      'HOD', 'Faculty/Staff', 'Student', 'Event Coordinator', 'Maintenance Staff'
    );
    when 'lateRecords' then
      return (a.role = 'HOD' and p_data ->> 'departmentId' = a.department_id)
        or (a.role = 'Security Personnel' and p_data ->> 'source' = 'gatepass'
          and p_data ->> 'recordedBy' = a.campus_user_id);
    when 'bookings' then
      if a.role = 'HOD' then
        return exists (
          select 1 from public.campus_access ca
          where ca.campus_user_id = p_data ->> 'requestedBy'
            and ca.department_id = a.department_id
        );
      end if;
      return a.role in ('Faculty/Staff', 'Event Coordinator')
        and p_data ->> 'requestedBy' = a.campus_user_id;
    when 'gatePasses' then
      return a.role = 'Security Personnel'
        and p_data ->> 'status' in ('approved', 'out', 'completed')
        or (
          a.role = 'HOD'
          and exists (
            select 1 from public.campus_access ca
            where ca.campus_user_id = p_data ->> 'studentId'
              and ca.department_id = a.department_id
          )
        )
        or (a.role = 'Student' and p_data ->> 'studentId' = a.campus_user_id);
    when 'events' then
      if a.role = 'HOD' then return p_data ->> 'departmentId' = a.department_id; end if;
      if a.role in ('Faculty/Staff', 'Event Coordinator') then
        return p_data ->> 'coordinatorId' = a.campus_user_id
          or (p_data ->> 'status' = 'approved' and p_data ->> 'date' >= current_date::text);
      end if;
      return a.role = 'Student' and (
        p_data ->> 'status' = 'approved'
        or exists (
          select 1 from public.campus_records r
          where r.collection = 'registrations'
            and r.data ->> 'eventId' = p_id
            and r.data ->> 'studentId' = a.campus_user_id
        )
      );
    when 'registrations' then
      if a.role = 'Student' then return p_data ->> 'studentId' = a.campus_user_id; end if;
      if a.role in ('HOD', 'Faculty/Staff', 'Event Coordinator') then
        return exists (
          select 1 from public.campus_records e
          where e.collection = 'events' and e.id = p_data ->> 'eventId'
            and (
              a.role = 'HOD' and e.data ->> 'departmentId' = a.department_id
              or a.role in ('Faculty/Staff', 'Event Coordinator')
                and e.data ->> 'coordinatorId' = a.campus_user_id
            )
        );
      end if;
      return false;
    when 'complaints' then
      return (a.role = 'HOD' and p_data ->> 'departmentId' = a.department_id)
        or (a.role = 'Faculty/Staff' and p_data ->> 'raisedBy' = a.campus_user_id)
        or (a.role = 'Student' and p_data ->> 'raisedBy' = a.campus_user_id)
        or (a.role = 'Maintenance Staff' and p_data ->> 'assignedTo' = a.campus_user_id);
    when 'notifications' then
      return p_data ->> 'userId' = a.campus_user_id;
    when 'announcements' then
      return p_data ->> 'scope' = 'campus'
        or p_data ->> 'scope' = 'department' and p_data ->> 'departmentId' = a.department_id
        or p_data ->> 'scope' = 'event' and (
          p_data ->> 'createdBy' = a.campus_user_id
          or exists (
            select 1 from public.campus_records r
            where r.collection = 'registrations'
              and r.data ->> 'eventId' = p_data ->> 'eventId'
              and r.data ->> 'studentId' = a.campus_user_id
          )
        );
    when 'messages' then
      return p_data ->> 'fromUserId' = a.campus_user_id
        or p_data ->> 'toUserId' = a.campus_user_id;
    when 'leaveRequests' then
      return p_data ->> 'requesterId' = a.campus_user_id
        or a.role = 'HOD' and p_data ->> 'departmentId' = a.department_id;
    when 'escalations' then
      return p_data ->> 'fromUserId' = a.campus_user_id
        or p_data ->> 'toRole' = a.role
          and (a.role <> 'HOD' or p_data ->> 'departmentId' = a.department_id);
    when 'securityReports' then
      return p_data ->> 'reportedBy' = a.campus_user_id
        or a.role in ('Super Admin', 'Campus Administrator');
    when 'responsibilities' then
      return p_data ->> 'assignedTo' = a.campus_user_id
        or p_data ->> 'assignedBy' = a.campus_user_id;
    when 'settings' then return a.role = 'Super Admin';
    when 'usedTokens' then return a.role = 'Security Personnel';
    when 'auditLogs' then return false;
    else return false;
  end case;
end
$$;

create or replace function public.can_insert_campus_record(p_collection text, p_id text, p_data jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
  bootstrap boolean;
begin
  select * into a from public.current_campus_access();
  if a.role is null then return false; end if;

  select not is_bootstrapped into bootstrap
  from public.campus_meta where id = true;
  if coalesce(bootstrap, true) then return true; end if;
  if a.role = 'Super Admin' then return true; end if;
  if a.role = 'Campus Administrator' then
    case p_collection
      when 'venues' then return true;
      when 'lateRecords' then return p_data ->> 'recordedBy' = a.campus_user_id;
      when 'events' then return p_data ->> 'coordinatorId' = a.campus_user_id and p_data ->> 'status' = 'approved';
      when 'complaints' then return p_data ->> 'raisedBy' = a.campus_user_id;
      when 'notifications' then return true;
      when 'auditLogs' then return p_data ->> 'userId' = a.campus_user_id;
      when 'announcements' then return p_data ->> 'scope' = 'campus'
        and p_data ->> 'createdBy' = a.campus_user_id;
      when 'messages' then return p_data ->> 'fromUserId' = a.campus_user_id;
      when 'escalations' then return p_data ->> 'fromUserId' = a.campus_user_id
        and p_data ->> 'toRole' = 'Super Admin';
      when 'responsibilities' then return p_data ->> 'assignedBy' = a.campus_user_id;
      else return false;
    end case;
  end if;

  case p_collection
    when 'users' then return false;
    when 'departments' then return false;
    when 'venues' then return false;
    when 'lateRecords' then
      return a.role = 'HOD' and p_data ->> 'departmentId' = a.department_id;
    when 'bookings' then return a.role in ('HOD', 'Faculty/Staff', 'Event Coordinator')
      and p_data ->> 'requestedBy' = a.campus_user_id
      and p_data ->> 'status' = case when a.role = 'HOD' then 'pending_admin' else 'pending_hod' end;
    when 'gatePasses' then
      return a.role in ('Student', 'Faculty/Staff') and p_data ->> 'studentId' = a.campus_user_id;
    when 'events' then return a.role in ('Faculty/Staff', 'Event Coordinator')
      and p_data ->> 'coordinatorId' = a.campus_user_id and p_data ->> 'status' = 'pending_hod';
    when 'registrations' then
      return a.role = 'Student' and p_data ->> 'studentId' = a.campus_user_id;
    when 'complaints' then
      return a.role in ('Faculty/Staff', 'Student') and p_data ->> 'raisedBy' = a.campus_user_id;
    when 'notifications' then return true;
    when 'auditLogs' then return true;
    when 'usedTokens' then return a.role = 'Security Personnel';
    when 'settings' then return false;
    when 'announcements' then
      return p_data ->> 'createdBy' = a.campus_user_id and (
        a.role = 'Campus Administrator' and p_data ->> 'scope' = 'campus'
        or a.role in ('HOD', 'Faculty/Staff') and p_data ->> 'scope' = 'department'
          and p_data ->> 'departmentId' = a.department_id
        or a.role = 'Event Coordinator' and p_data ->> 'scope' = 'event'
          and exists (
            select 1 from public.campus_records e
            where e.collection = 'events' and e.id = p_data ->> 'eventId'
              and e.data ->> 'coordinatorId' = a.campus_user_id
          )
      );
    when 'messages' then return p_data ->> 'fromUserId' = a.campus_user_id
      and exists (select 1 from public.campus_access recipient
        where recipient.campus_user_id = p_data ->> 'toUserId' and recipient.enabled);
    when 'leaveRequests' then return a.role = 'Faculty/Staff'
      and p_data ->> 'requesterId' = a.campus_user_id
      and p_data ->> 'departmentId' = a.department_id;
    when 'escalations' then return p_data ->> 'fromUserId' = a.campus_user_id
      and (a.role = 'HOD' and p_data ->> 'toRole' = 'Campus Administrator'
        and p_data ->> 'departmentId' = a.department_id);
    when 'securityReports' then return a.role = 'Security Personnel'
      and p_data ->> 'reportedBy' = a.campus_user_id;
    when 'responsibilities' then return false;
    else return false;
  end case;
end
$$;

create or replace function public.can_update_campus_record(p_collection text, p_id text, p_data jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
  requester_department text;
  event_record jsonb;
begin
  select * into a from public.current_campus_access();
  if a.role is null then return false; end if;
  if a.role = 'Super Admin' then return true; end if;

  case p_collection
    when 'users' then return p_id = a.campus_user_id;
    when 'venues' then
      return a.role = 'Campus Administrator'
        or (
          a.role in ('HOD', 'Faculty/Staff', 'Student', 'Maintenance Staff')
          and (
            p_data ->> 'status' = 'maintenance'
            and exists (
              select 1 from public.campus_records c
              where c.collection = 'complaints' and c.data ->> 'venueId' = p_id
                and c.data ->> 'status' <> 'resolved'
            )
            or p_data ->> 'status' = 'available'
            and not exists (
              select 1 from public.campus_records c
              where c.collection = 'complaints' and c.data ->> 'venueId' = p_id
                and c.data ->> 'status' <> 'resolved'
            )
          )
        );
    when 'lateRecords' then
      return a.role = 'Campus Administrator'
        or a.role = 'HOD'
        and p_data ->> 'departmentId' = a.department_id;
    when 'bookings' then
      select ca.department_id into requester_department
      from public.campus_access ca
      where ca.campus_user_id = p_data ->> 'requestedBy';
      return (a.role = 'Campus Administrator' and p_data ->> 'status' in ('approved', 'rejected'))
        or (a.role = 'HOD' and requester_department = a.department_id)
        or (a.role in ('Faculty/Staff', 'Event Coordinator') and p_data ->> 'requestedBy' = a.campus_user_id);
    when 'gatePasses' then
      return a.role = 'HOD'
        and exists (
          select 1 from public.campus_access ca
          where ca.campus_user_id = p_data ->> 'studentId'
            and ca.department_id = a.department_id
        );
    when 'events' then
      return (a.role = 'Campus Administrator' and p_data ->> 'status' in ('approved', 'rejected', 'completed'))
        or (a.role = 'HOD' and p_data ->> 'departmentId' = a.department_id)
        or (a.role in ('Faculty/Staff', 'Event Coordinator') and p_data ->> 'coordinatorId' = a.campus_user_id);
    when 'registrations' then
      if a.role = 'Student' then
        return p_data ->> 'studentId' = a.campus_user_id;
      end if;
      if a.role in ('Faculty/Staff', 'Event Coordinator', 'HOD', 'Campus Administrator') then
        select r.data into event_record from public.campus_records r
        where r.collection = 'events' and r.id = p_data ->> 'eventId';
        return (a.role in ('Faculty/Staff', 'Event Coordinator') and event_record ->> 'coordinatorId' = a.campus_user_id)
          or (a.role = 'HOD' and event_record ->> 'departmentId' = a.department_id);
      end if;
      return false;
    when 'complaints' then
      return a.role = 'Campus Administrator'
        or (a.role = 'HOD' and p_data ->> 'departmentId' = a.department_id)
        or (a.role = 'Maintenance Staff' and p_data ->> 'assignedTo' = a.campus_user_id);
    when 'notifications' then return p_data ->> 'userId' = a.campus_user_id;
    when 'leaveRequests' then return a.role = 'HOD'
      and p_data ->> 'departmentId' = a.department_id;
    when 'escalations' then return p_data ->> 'toRole' = a.role
      and (a.role <> 'HOD' or p_data ->> 'departmentId' = a.department_id);
    when 'securityReports' then return a.role in ('Super Admin', 'Campus Administrator');
    when 'responsibilities' then return a.role in ('Super Admin', 'Campus Administrator')
      or p_data ->> 'assignedTo' = a.campus_user_id;
    else return false;
  end case;
end
$$;

create or replace function public.campus_venue_has_clash(
  p_venue_id text, p_date text, p_start text, p_end text, p_exclude_id text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.campus_records r
    where r.collection in ('bookings', 'events')
      and r.id <> coalesce(p_exclude_id, '')
      and r.data ->> 'venueId' = p_venue_id
      and r.data ->> 'date' = p_date
      and r.data ->> 'status' = 'approved'
      and p_start < (r.data ->> 'endTime')
      and p_end > (r.data ->> 'startTime')
  )
$$;

create or replace function public.validate_campus_record_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
  venue_record jsonb;
  event_record jsonb;
  registration_count integer;
begin
  select * into a from public.current_campus_access();
  if coalesce(current_setting('campus.signup', true), 'false') = 'true' then
    return new;
  end if;
  if exists (
    select 1 from public.campus_meta where id = true and not is_bootstrapped
  ) then
    return new;
  end if;
  if a.role = 'Super Admin' then return new; end if;

  case new.collection
    when 'lateRecords' then
      if new.data ->> 'recordedBy' is distinct from a.campus_user_id
        or (
          a.role = 'Security Personnel' and new.data ->> 'source' <> 'gatepass'
        )
        or a.role not in ('HOD', 'Campus Administrator', 'Security Personnel')
        or (
          a.role = 'HOD'
          and new.data ->> 'departmentId' <> a.department_id
        )
        or not exists (
          select 1 from public.campus_access ca
          where ca.campus_user_id = new.data ->> 'studentId'
            and ca.role = 'Student'
            and ca.department_id = new.data ->> 'departmentId'
        ) then
        raise exception 'This role cannot record this late arrival.';
      end if;
    when 'bookings' then
      if a.role not in ('HOD', 'Faculty/Staff', 'Event Coordinator')
        or new.data ->> 'requestedBy' is distinct from a.campus_user_id
        or new.data ->> 'purpose' is null
        or new.data ->> 'status' <> case when a.role = 'HOD' then 'pending_admin' else 'pending_hod' end
        or new.data ->> 'date' is null
        or new.data ->> 'venueId' is null
        or new.data ->> 'startTime' is null
        or new.data ->> 'endTime' is null
        or new.data ->> 'endTime' <= new.data ->> 'startTime' then
        raise exception 'Invalid hall booking request.';
      end if;
      select r.data into venue_record from public.campus_records r
      where r.collection = 'venues' and r.id = new.data ->> 'venueId';
      if venue_record is null
        or venue_record ->> 'type' <> 'hall'
        or venue_record ->> 'status' <> 'available'
        or new.data ->> 'attendees' is null
        or venue_record ->> 'capacity' is null
        or (new.data ->> 'attendees')::integer > (venue_record ->> 'capacity')::integer then
        raise exception 'The selected hall is unavailable or too small.';
      end if;
      perform pg_advisory_xact_lock(hashtext(
        (new.data ->> 'venueId') || ':' || (new.data ->> 'date')
      ));
      if public.campus_venue_has_clash(
        new.data ->> 'venueId', new.data ->> 'date',
        new.data ->> 'startTime', new.data ->> 'endTime', null
      ) then
        raise exception 'This hall has a conflicting booking or event.';
      end if;
    when 'gatePasses' then
      if a.role not in ('Student', 'Faculty/Staff')
        or new.data ->> 'studentId' is distinct from a.campus_user_id
        or length(trim(coalesce(new.data ->> 'reason', ''))) = 0
        or new.data ->> 'status' <> 'pending'
        or new.data ->> 'token' is not null
        or new.data ->> 'actualExit' is not null
        or new.data ->> 'actualReturn' is not null
        or new.data ->> 'outTime' is null
        or new.data ->> 'expectedReturn' is null
        or new.data ->> 'expectedReturn' <= new.data ->> 'outTime' then
        raise exception 'Invalid student gate-pass request.';
      end if;
      if new.data ->> 'isOnDuty' = 'true' and not exists (
        select 1 from public.campus_records r
        where r.collection = 'events' and r.id = new.data ->> 'eventId'
          and r.data ->> 'status' = 'approved'
          and r.data ->> 'date' >= current_date::text
          and (
            a.role = 'Faculty/Staff' and r.data ->> 'coordinatorId' = a.campus_user_id
            or a.role = 'Student' and exists (
              select 1 from public.campus_records reg
              where reg.collection = 'registrations'
                and reg.data ->> 'eventId' = r.id
                and reg.data ->> 'studentId' = a.campus_user_id
            )
          )
      ) then
        raise exception 'On-duty passes require an approved campus event.';
      end if;
    when 'events' then
      if not (
          a.role in ('Faculty/Staff', 'Event Coordinator')
          and new.data ->> 'status' = 'pending_hod'
          or a.role = 'Campus Administrator'
          and new.data ->> 'status' = 'approved'
        )
        or new.data ->> 'coordinatorId' is distinct from a.campus_user_id
        or new.data ->> 'title' is null
        or new.data ->> 'description' is null
        or new.data ->> 'maxParticipants' is null
        or (new.data ->> 'maxParticipants')::integer < 1
        or new.data ->> 'date' is null
        or new.data ->> 'venueId' is null
        or new.data ->> 'startTime' is null
        or new.data ->> 'endTime' is null
        or new.data ->> 'endTime' <= new.data ->> 'startTime' then
        raise exception 'Invalid event request.';
      end if;
      select r.data into venue_record from public.campus_records r
      where r.collection = 'venues' and r.id = new.data ->> 'venueId';
      if venue_record is null or venue_record ->> 'status' <> 'available' then
        raise exception 'The selected venue is unavailable.';
      end if;
      perform pg_advisory_xact_lock(hashtext(
        (new.data ->> 'venueId') || ':' || (new.data ->> 'date')
      ));
      if public.campus_venue_has_clash(
        new.data ->> 'venueId', new.data ->> 'date',
        new.data ->> 'startTime', new.data ->> 'endTime', null
      ) then
        raise exception 'This venue has a conflicting booking or event.';
      end if;
    when 'registrations' then
      if a.role <> 'Student' or new.data ->> 'studentId' is distinct from a.campus_user_id then
        raise exception 'Students may only register themselves.';
      end if;
      select r.data into event_record from public.campus_records r
      where r.collection = 'events' and r.id = new.data ->> 'eventId';
      if event_record is null or event_record ->> 'status' <> 'approved' then
        raise exception 'Registration is only open for approved events.';
      end if;
      perform pg_advisory_xact_lock(0, hashtext(new.data ->> 'eventId'));
      select count(*) into registration_count from public.campus_records r
      where r.collection = 'registrations' and r.data ->> 'eventId' = new.data ->> 'eventId';
      if registration_count >= (event_record ->> 'maxParticipants')::integer then
        raise exception 'This event is full.';
      end if;
    when 'complaints' then
      if a.role not in ('Campus Administrator', 'Faculty/Staff', 'Student')
        or new.data ->> 'raisedBy' is distinct from a.campus_user_id
        or new.data ->> 'status' <> 'open'
        or new.data ->> 'category' is null
        or new.data ->> 'category' not in ('Electrical', 'Plumbing', 'IT/Network', 'Furniture', 'Cleaning', 'Other')
        or length(trim(coalesce(new.data ->> 'description', ''))) < 8 then
        raise exception 'Invalid complaint submission.';
      end if;
    when 'venues' then
      if a.role <> 'Campus Administrator'
        or new.data ->> 'name' is null
        or new.data ->> 'roomNo' is null
        or new.data ->> 'capacity' is null
        or (new.data ->> 'capacity')::integer < 1 then
        raise exception 'Only Campus Administrators may add venues.';
      end if;
    when 'auditLogs' then
      if new.data ->> 'userId' is distinct from a.campus_user_id then
        raise exception 'Audit entries must identify the active user.';
      end if;
    when 'notifications' then return new;
    when 'announcements' then
      if new.data ->> 'createdBy' is distinct from a.campus_user_id
        or new.data ->> 'title' is null
        or new.data ->> 'body' is null
        or not (
          a.role in ('Super Admin', 'Campus Administrator') and new.data ->> 'scope' = 'campus'
          or a.role in ('HOD', 'Faculty/Staff') and new.data ->> 'scope' = 'department'
            and new.data ->> 'departmentId' = a.department_id
          or a.role = 'Event Coordinator' and new.data ->> 'scope' = 'event'
            and exists (select 1 from public.campus_records e
              where e.collection = 'events' and e.id = new.data ->> 'eventId'
                and e.data ->> 'coordinatorId' = a.campus_user_id and e.data ->> 'status' = 'approved')
        ) then
        raise exception 'You cannot publish to this announcement audience.';
      end if;
    when 'messages' then
      if new.data ->> 'fromUserId' is distinct from a.campus_user_id
        or new.data ->> 'toUserId' is null
        or new.data ->> 'toUserId' = a.campus_user_id
        or length(trim(coalesce(new.data ->> 'body', ''))) = 0
        or length(new.data ->> 'body') > 2000
        or not exists (
          select 1 from public.campus_access recipient
          where recipient.campus_user_id = new.data ->> 'toUserId'
            and recipient.enabled
            and (
              a.role = 'Super Admin'
              or a.role in ('Student', 'Faculty/Staff', 'Event Coordinator')
                and (recipient.role = 'Campus Administrator'
                  or recipient.role = 'HOD' and recipient.department_id = a.department_id)
              or a.role = 'HOD' and recipient.role in ('Campus Administrator', 'Super Admin', 'Faculty/Staff')
                and (recipient.role <> 'Faculty/Staff' or recipient.department_id = a.department_id)
              or a.role = 'Campus Administrator' and recipient.role in ('Super Admin', 'HOD', 'Faculty/Staff', 'Security Personnel', 'Maintenance Staff', 'Event Coordinator')
              or a.role in ('Security Personnel', 'Maintenance Staff')
                and recipient.role = 'Campus Administrator'
            )
        ) then
        raise exception 'You cannot message this recipient.';
      end if;
    when 'leaveRequests' then
      if a.role <> 'Faculty/Staff'
        or new.data ->> 'requesterId' is distinct from a.campus_user_id
        or new.data ->> 'departmentId' is distinct from a.department_id
        or new.data ->> 'status' <> 'pending'
        or (new.data ->> 'endDate')::date < (new.data ->> 'startDate')::date
        or length(trim(coalesce(new.data ->> 'reason', ''))) = 0 then
        raise exception 'Invalid leave request.';
      end if;
    when 'escalations' then
      if new.data ->> 'fromUserId' is distinct from a.campus_user_id
        or length(trim(coalesce(new.data ->> 'note', ''))) = 0
        or not (
          a.role = 'HOD' and new.data ->> 'toRole' = 'Campus Administrator'
            and new.data ->> 'departmentId' = a.department_id
          or a.role = 'Campus Administrator' and new.data ->> 'toRole' = 'Super Admin'
        ) then
        raise exception 'You cannot forward this escalation.';
      end if;
    when 'securityReports' then
      if not (
        a.role = 'Security Personnel' and new.data ->> 'reportedBy' = a.campus_user_id
        or a.role = 'Maintenance Staff' and new.data ->> 'reportedBy' = a.campus_user_id
          and new.data ->> 'category' = 'maintenance'
      )
        or length(trim(coalesce(new.data ->> 'description', ''))) < 8 then
        raise exception 'Invalid incident or resource report.';
      end if;
    when 'responsibilities' then
      if a.role not in ('Super Admin', 'Campus Administrator')
        or new.data ->> 'assignedBy' is distinct from a.campus_user_id
        or not exists (select 1 from public.campus_access assignee
          where assignee.campus_user_id = new.data ->> 'assignedTo'
            and assignee.role in ('HOD', 'Faculty/Staff', 'Security Personnel', 'Maintenance Staff', 'Event Coordinator')
            and assignee.enabled)
        or length(trim(coalesce(new.data ->> 'title', ''))) = 0
        or new.data ->> 'dueDate' is null then
        raise exception 'Invalid operational responsibility.';
      end if;
    when 'usedTokens' then
      if a.role <> 'Security Personnel' or new.data ->> 'usedBy' is distinct from a.campus_user_id then
        raise exception 'Only Security Personnel may consume a pass token.';
      end if;
    else
      raise exception 'This role cannot create this record.';
  end case;
  return new;
end
$$;

create or replace function public.validate_campus_record_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
  event_record jsonb;
begin
  if new.collection <> old.collection or new.id <> old.id then
    raise exception 'Record identity cannot be changed.';
  end if;
  select * into a from public.current_campus_access();
  if a.role = 'Super Admin' then
    if new.collection = 'users'
      and old.data ->> 'role' = 'Super Admin'
      and new.data ->> 'role' <> 'Super Admin'
      and (select count(*) from public.campus_records r
        where r.collection = 'users' and r.data ->> 'role' = 'Super Admin') <= 1 then
      raise exception 'The last Super Admin cannot be demoted.';
    end if;
    if new.collection = 'users' and old.id = a.campus_user_id
      and new.data ->> 'role' <> 'Super Admin' then
      raise exception 'You cannot remove your active Super Admin role.';
    end if;
    return new;
  end if;

  case new.collection
    when 'users' then
      if old.id <> a.campus_user_id
        or (old.data - array['phone']) is distinct from (new.data - array['phone'])
        or length(trim(coalesce(new.data ->> 'phone', ''))) < 5 then
        raise exception 'You may only update your own phone number.';
      end if;
    when 'gatePasses' then
      if a.role = 'HOD' then
        if old.data ->> 'status' <> 'pending'
          or old.data ->> 'studentId' = a.campus_user_id
          or new.data ->> 'status' not in ('approved', 'rejected')
          or new.data ->> 'approvedBy' <> a.campus_user_id
          or (old.data - array['status', 'approvedBy', 'remarks', 'token'])
            is distinct from (new.data - array['status', 'approvedBy', 'remarks', 'token']) then
          raise exception 'Approvers may only approve or reject pending passes in their department.';
        end if;
      elsif a.role = 'Security Personnel' then
        if old.data ->> 'status' = 'approved' and new.data ->> 'status' = 'out'
          and new.data ->> 'actualExit' is not null
          and (old.data - array['status', 'actualExit', 'exitLat', 'exitLng'])
            is not distinct from (new.data - array['status', 'actualExit', 'exitLat', 'exitLng']) then
          return new;
        end if;
        if old.data ->> 'status' = 'out' and new.data ->> 'status' = 'completed'
          and new.data ->> 'actualReturn' is not null
          and (old.data - array['status', 'actualReturn', 'returnLat', 'returnLng'])
            is not distinct from (new.data - array['status', 'actualReturn', 'returnLat', 'returnLng']) then
          return new;
        end if;
        raise exception 'Security may only scan an approved exit or an active return.';
      else
        raise exception 'This role cannot update gate passes.';
      end if;
    when 'bookings' then
      if new.data ->> 'status' in ('pending_admin', 'approved') then
        perform pg_advisory_xact_lock(0, hashtext(
          (new.data ->> 'venueId') || ':' || (new.data ->> 'date')
        ));
        if public.campus_venue_has_clash(
          new.data ->> 'venueId', new.data ->> 'date',
          new.data ->> 'startTime', new.data ->> 'endTime', new.id
        ) then
          raise exception 'This hall now has a conflicting booking or event.';
        end if;
      end if;
      if a.role = 'HOD' then
        if old.data ->> 'status' <> 'pending_hod'
          or new.data ->> 'status' not in ('pending_admin', 'rejected')
          or (old.data - array['status', 'remarks'])
            is distinct from (new.data - array['status', 'remarks']) then
          raise exception 'HODs may only review pending department bookings.';
        end if;
      elsif a.role = 'Campus Administrator' then
        if not (
          old.data ->> 'status' = 'pending_admin'
          or old.data ->> 'status' = 'pending_hod'
            and exists (select 1 from public.campus_records e
              where e.collection = 'escalations' and e.data ->> 'recordType' = 'Hall booking'
                and e.data ->> 'recordId' = old.id and e.data ->> 'toRole' = 'Campus Administrator'
                and e.data ->> 'status' = 'open')
        )
          or new.data ->> 'status' not in ('approved', 'rejected')
          or (old.data - array['status', 'remarks'])
            is distinct from (new.data - array['status', 'remarks']) then
          raise exception 'Campus Administrators may only review pending campus bookings.';
        end if;
      elsif a.role in ('Faculty/Staff', 'Event Coordinator') then
        if old.data ->> 'requestedBy' <> a.campus_user_id
          or new.data ->> 'status' <> 'cancelled'
          or old.data ->> 'status' in ('cancelled', 'rejected')
          or (old.data ->> 'date')::date < current_date
          or ((old.data ->> 'date')::date = current_date
            and old.data ->> 'startTime' <= to_char(localtime, 'HH24:MI'))
          or (old.data - array['status']) is distinct from (new.data - array['status']) then
          raise exception 'You may only cancel your own booking before its start time.';
        end if;
      else
        raise exception 'This role cannot update bookings.';
      end if;
    when 'events' then
      if new.data ->> 'status' in ('pending_admin', 'approved') then
        perform pg_advisory_xact_lock(0, hashtext(
          (new.data ->> 'venueId') || ':' || (new.data ->> 'date')
        ));
        if public.campus_venue_has_clash(
          new.data ->> 'venueId', new.data ->> 'date',
          new.data ->> 'startTime', new.data ->> 'endTime', new.id
        ) then
          raise exception 'This venue now has a conflicting booking or event.';
        end if;
      end if;
      if a.role = 'HOD' then
        if old.data ->> 'status' <> 'pending_hod'
          or new.data ->> 'status' not in ('pending_admin', 'rejected')
          or (old.data - array['status', 'remarks'])
            is distinct from (new.data - array['status', 'remarks']) then
          raise exception 'HODs may only review pending department events.';
        end if;
      elsif a.role = 'Campus Administrator' then
        if (old.data ->> 'status' = 'pending_admin'
            or old.data ->> 'status' = 'pending_hod'
              and exists (select 1 from public.campus_records e
                where e.collection = 'escalations' and e.data ->> 'recordType' = 'Event proposal'
                  and e.data ->> 'recordId' = old.id and e.data ->> 'toRole' = 'Campus Administrator'
                  and e.data ->> 'status' = 'open'))
          and new.data ->> 'status' in ('approved', 'rejected')
          and (old.data - array['status', 'remarks'])
            is not distinct from (new.data - array['status', 'remarks']) then
          return new;
        end if;
        if old.data ->> 'status' = 'approved'
          and new.data ->> 'status' = 'completed'
          and (old.data ->> 'date')::date <= current_date
          and (old.data - array['status']) is not distinct from (new.data - array['status']) then
          return new;
        end if;
        raise exception 'Campus Administrators may only review or complete campus events.';
      elsif a.role in ('Faculty/Staff', 'Event Coordinator') then
        if old.data ->> 'coordinatorId' <> a.campus_user_id
          or old.data ->> 'status' <> 'approved'
          or new.data ->> 'status' <> 'completed'
          or (old.data ->> 'date')::date > current_date
          or (old.data - array['status']) is distinct from (new.data - array['status']) then
          raise exception 'You may only complete your own approved event after its date.';
        end if;
      else
        raise exception 'This role cannot update events.';
      end if;
    when 'registrations' then
      if a.role = 'Student' then
        select r.data into event_record from public.campus_records r
        where r.collection = 'events' and r.id = old.data ->> 'eventId';
        if old.data ->> 'studentId' <> a.campus_user_id
          or old.data ->> 'attended' <> 'true'
          or event_record ->> 'status' <> 'completed'
          or (old.data - array['rating', 'feedback'])
            is distinct from (new.data - array['rating', 'feedback'])
          or (new.data ->> 'rating' is not null
            and (new.data ->> 'rating')::integer not between 1 and 5)
          or length(coalesce(new.data ->> 'feedback', '')) > 1000 then
          raise exception 'Students may only leave feedback for events they attended.';
        end if;
      elsif a.role in ('HOD', 'Faculty/Staff', 'Event Coordinator') then
        select r.data into event_record from public.campus_records r
        where r.collection = 'events' and r.id = old.data ->> 'eventId';
        if old.data ->> 'attended' <> 'false'
          or new.data ->> 'attended' <> 'true'
          or new.data ->> 'attendedAt' is null
          or (old.data - array['attended', 'attendedAt'])
            is distinct from (new.data - array['attended', 'attendedAt'])
          or not (
            event_record ->> 'coordinatorId' = a.campus_user_id
            or (a.role = 'HOD' and event_record ->> 'departmentId' = a.department_id)
          ) then
          raise exception 'Only an event coordinator or its HOD may mark attendance.';
        end if;
      else
        raise exception 'This role cannot update event registrations.';
      end if;
    when 'lateRecords' then
      if a.role not in ('Campus Administrator', 'HOD')
        or a.role = 'HOD' and old.data ->> 'departmentId' <> a.department_id
        or old.data ->> 'idCollected' <> 'true'
        or old.data ->> 'idReturned' = 'true'
        or new.data ->> 'idReturned' <> 'true'
        or (old.data - array['idReturned', 'returnedAt'])
          is distinct from (new.data - array['idReturned', 'returnedAt']) then
        raise exception 'You may only mark an unreturned student ID as returned.';
      end if;
    when 'complaints' then
      if a.role = 'Campus Administrator' then
        if new.data ->> 'status' not in ('open', 'assigned', 'in_progress', 'resolved')
          or new.data ->> 'priority' not in ('low', 'medium', 'high', 'critical')
          or (old.data - array['status', 'resolutionNote', 'resolvedAt', 'timeline', 'note', 'assignedTo', 'priority', 'departmentId'])
            is distinct from (new.data - array['status', 'resolutionNote', 'resolvedAt', 'timeline', 'note', 'assignedTo', 'priority', 'departmentId'])
          or new.data ->> 'assignedTo' is not null and not exists (
            select 1 from public.campus_access ca
            where ca.campus_user_id = new.data ->> 'assignedTo'
              and ca.role = 'Maintenance Staff' and ca.enabled
          ) then
          raise exception 'Choose a valid complaint status and priority.';
        end if;
      elsif a.role = 'HOD' then
        raise exception 'HODs may monitor department complaints but cannot change them.';
      elsif a.role = 'Maintenance Staff' then
        if old.data ->> 'assignedTo' <> a.campus_user_id
          or new.data ->> 'assignedTo' <> a.campus_user_id
          or new.data ->> 'status' not in ('in_progress', 'resolved')
          or new.data ->> 'status' = 'resolved' and (
            length(trim(coalesce(new.data ->> 'resolutionNote', ''))) = 0
            or new.data ->> 'completionPhoto' is null
          )
          or (old.data - array['status', 'resolutionNote', 'resolvedAt', 'timeline', 'note', 'completionPhoto'])
            is distinct from (new.data - array['status', 'resolutionNote', 'resolvedAt', 'timeline', 'note', 'completionPhoto']) then
          raise exception 'Maintenance staff may only update their assigned task status and resolution.';
        end if;
      else
        raise exception 'This role cannot update complaints.';
      end if;
    when 'notifications' then
      if old.data ->> 'userId' <> a.campus_user_id
        or (old.data - array['read']) is distinct from (new.data - array['read'])
        or new.data ->> 'read' <> 'true' then
        raise exception 'You may only mark your own notifications as read.';
      end if;
    when 'leaveRequests' then
      if a.role <> 'HOD'
        or old.data ->> 'departmentId' <> a.department_id
        or old.data ->> 'status' <> 'pending'
        or new.data ->> 'status' not in ('approved', 'rejected')
        or new.data ->> 'reviewedBy' <> a.campus_user_id
        or (old.data - array['status', 'reviewedBy', 'remarks'])
          is distinct from (new.data - array['status', 'reviewedBy', 'remarks']) then
        raise exception 'You may only decide pending leave requests in your department.';
      end if;
    when 'escalations' then
      if old.data ->> 'toRole' <> a.role
        or old.data ->> 'status' <> 'open'
        or new.data ->> 'status' <> 'resolved'
        or new.data ->> 'resolvedBy' <> a.campus_user_id
        or (old.data - array['status', 'resolvedBy', 'resolvedAt'])
          is distinct from (new.data - array['status', 'resolvedBy', 'resolvedAt']) then
        raise exception 'You may only resolve escalations assigned to your role.';
      end if;
    when 'securityReports' then
      if a.role not in ('Super Admin', 'Campus Administrator')
        or old.data ->> 'status' <> 'open'
        or new.data ->> 'status' <> 'reviewed'
        or new.data ->> 'reviewedBy' <> a.campus_user_id
        or (old.data - array['status', 'reviewedBy', 'reviewedAt'])
          is distinct from (new.data - array['status', 'reviewedBy', 'reviewedAt']) then
        raise exception 'Only campus administrators can review incident reports.';
      end if;
    when 'responsibilities' then
      if old.data ->> 'assignedTo' <> a.campus_user_id
        and a.role not in ('Super Admin', 'Campus Administrator')
        or new.data ->> 'status' not in ('in_progress', 'completed')
        or (old.data - array['status', 'updatedAt'])
          is distinct from (new.data - array['status', 'updatedAt']) then
        raise exception 'You may only update assigned operational work.';
      end if;
    when 'venues' then
      if a.role = 'Campus Administrator' then
        return new;
      end if;
      if (old.data - array['status']) is distinct from (new.data - array['status']) then
        raise exception 'Only Campus Administrators may edit venue details.';
      end if;
    else
      raise exception 'This role cannot update this record.';
  end case;
  return new;
end
$$;

create or replace function public.sync_campus_access()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
  a record;
begin
  if tg_op = 'DELETE' then
    if old.collection = 'users' then
      select * into a from public.current_campus_access();
      if coalesce(current_setting('campus.resetting', true), 'false') <> 'true'
        and a.role = 'Super Admin' and (
        old.id = a.campus_user_id
        or old.data ->> 'role' = 'Super Admin'
          and (select count(*) from public.campus_records r
            where r.collection = 'users' and r.data ->> 'role' = 'Super Admin') <= 1
      ) then
        raise exception 'You cannot delete the active or last Super Admin account.';
      end if;
      if coalesce(current_setting('campus.resetting', true), 'false') <> 'true' then
        update public.campus_access set enabled = false where campus_user_id = old.id;
      end if;
    end if;
    return old;
  end if;

  if new.collection = 'users' then
    if new.data ->> 'role' is null or new.data ->> 'role' not in (
      'Super Admin', 'Campus Administrator', 'HOD', 'Faculty/Staff',
      'Student', 'Security Personnel', 'Maintenance Staff', 'Event Coordinator'
    ) or position('@' in coalesce(new.data ->> 'email', '')) < 2 then
      raise exception 'User profile requires a valid campus role and email address.';
    end if;
    if tg_op = 'UPDATE' and old.collection = 'users'
      and lower(coalesce(old.data ->> 'email', '')) <> lower(coalesce(new.data ->> 'email', '')) then
      update public.campus_access set enabled = false where campus_user_id = old.id;
    end if;
    insert into public.campus_access (email, campus_user_id, role, department_id, enabled)
    values (
      lower(new.data ->> 'email'),
      new.id,
      new.data ->> 'role',
      new.data ->> 'departmentId',
      coalesce(new.data ->> 'status', 'approved') = 'approved'
    )
    on conflict (email) do update set
      email = excluded.email,
      campus_user_id = excluded.campus_user_id,
      role = excluded.role,
      department_id = excluded.department_id,
      enabled = excluded.enabled;
  end if;
  return new;
end
$$;

create or replace function public.complete_campus_bootstrap()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.current_campus_access()) then
    raise exception 'A valid campus account is required to initialize the demo database.';
  end if;
  update public.campus_meta set is_bootstrapped = true where id = true;
end
$$;

create or replace function public.submit_campus_signup(
  p_email text,
  p_name text,
  p_phone text,
  p_role text,
  p_department_id text,
  p_register_no text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  profile_id text;
  normalized_email text;
begin
  normalized_email := lower(trim(p_email));
  if position('@' in normalized_email) < 2
    or length(trim(coalesce(p_name, ''))) < 2
    or length(trim(coalesce(p_phone, ''))) < 5
    or length(trim(coalesce(p_register_no, ''))) < 2
    or p_role not in ('Student', 'Faculty/Staff') then
    raise exception 'Invalid sign-up details.';
  end if;
  if exists (
    select 1 from public.campus_records r
    where r.collection = 'users'
      and lower(r.data ->> 'email') = normalized_email
  ) or exists (
    select 1 from public.campus_access a
    where lower(a.email) = normalized_email
  ) then
    raise exception 'An account already exists with this email.';
  end if;

  profile_id := 'pending-' || replace(gen_random_uuid()::text, '-', '');
  perform set_config('campus.signup', 'true', true);
  insert into public.campus_records (collection, id, data)
  values (
    'users',
    profile_id,
    jsonb_build_object(
      'id', profile_id,
      'name', trim(p_name),
      'email', normalized_email,
      'phone', trim(p_phone),
      'role', p_role,
      'departmentId', p_department_id,
      'registerNo', trim(p_register_no),
      'status', 'pending'
    )
  );
  perform set_config('campus.signup', 'false', true);
  return profile_id;
end
$$;

create or replace function public.reset_campus_demo()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_campus_admin() then
    raise exception 'Only the Super Admin can reset demo data.';
  end if;
  perform set_config('campus.resetting', 'true', true);
  delete from public.campus_records;
  perform set_config('campus.resetting', 'false', true);
  update public.campus_access
  set enabled = lower(email) = lower(auth.jwt() ->> 'email');
  update public.campus_meta set is_bootstrapped = false where id = true;
end
$$;

drop trigger if exists campus_records_sync_access on public.campus_records;
create trigger campus_records_sync_access
after insert or update or delete on public.campus_records
for each row execute function public.sync_campus_access();

drop trigger if exists campus_records_validate_update on public.campus_records;
create trigger campus_records_validate_update
before update on public.campus_records
for each row execute function public.validate_campus_record_update();

drop trigger if exists campus_records_validate_insert on public.campus_records;
create trigger campus_records_validate_insert
before insert on public.campus_records
for each row execute function public.validate_campus_record_insert();

drop policy if exists "Signed-in campus users can read records" on public.campus_records;
drop policy if exists "Signed-in campus users can insert records" on public.campus_records;
drop policy if exists "Signed-in campus users can update records" on public.campus_records;
drop policy if exists "Signed-in campus users can delete records" on public.campus_records;
drop policy if exists "Campus role can read authorized records" on public.campus_records;
drop policy if exists "Campus role can insert authorized records" on public.campus_records;
drop policy if exists "Campus role can update authorized records" on public.campus_records;
drop policy if exists "Campus administrators can delete records" on public.campus_records;

create policy "Campus role can read authorized records"
  on public.campus_records for select to authenticated
  using (public.can_read_campus_record(collection, id, data));

create policy "Campus role can insert authorized records"
  on public.campus_records for insert to authenticated
  with check (public.can_insert_campus_record(collection, id, data));

create policy "Campus role can update authorized records"
  on public.campus_records for update to authenticated
  using (public.can_read_campus_record(collection, id, data)
    and public.can_update_campus_record(collection, id, data))
  with check (public.can_update_campus_record(collection, id, data));

create policy "Campus administrators can delete records"
  on public.campus_records for delete to authenticated
  using (public.is_campus_admin());

revoke all on public.campus_access, public.campus_meta from anon, authenticated;
revoke all on function public.current_campus_access() from public, anon;
revoke all on function public.is_campus_admin() from public, anon;
revoke all on function public.can_read_campus_record(text, text, jsonb) from public, anon;
revoke all on function public.can_insert_campus_record(text, text, jsonb) from public, anon;
revoke all on function public.can_update_campus_record(text, text, jsonb) from public, anon;
revoke all on function public.sync_campus_access() from public, anon;
revoke all on function public.validate_campus_record_update() from public, anon;
revoke all on function public.validate_campus_record_insert() from public, anon;
revoke all on function public.campus_venue_has_clash(text, text, text, text, text) from public, anon;
revoke all on function public.complete_campus_bootstrap() from public, anon;
revoke all on function public.reset_campus_demo() from public, anon;
revoke all on function public.submit_campus_signup(text, text, text, text, text, text) from public, anon;
grant execute on function public.current_campus_access() to authenticated;
grant execute on function public.is_campus_admin() to authenticated;
grant execute on function public.can_read_campus_record(text, text, jsonb) to authenticated;
grant execute on function public.can_insert_campus_record(text, text, jsonb) to authenticated;
grant execute on function public.can_update_campus_record(text, text, jsonb) to authenticated;
grant execute on function public.campus_venue_has_clash(text, text, text, text, text) to authenticated;
grant execute on function public.complete_campus_bootstrap() to authenticated;
grant execute on function public.reset_campus_demo() to authenticated;
grant execute on function public.submit_campus_signup(text, text, text, text, text, text) to anon, authenticated;
grant usage on schema public to authenticated;
grant usage on schema public to anon;
grant select, insert, update, delete on public.campus_records to authenticated;
