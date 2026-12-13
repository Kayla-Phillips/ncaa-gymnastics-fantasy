-- Invites now work in both orders and can be taken back.
-- 1. Inviting an email that already signed in (before being invited) adds that account to the league.
-- 2. Removing an invite removes that member, with their lineups, results and push subscriptions.
--    It never removes whoever is doing the removing, so the admin can't lock themselves out.

create function invite_added() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into members (user_id, name, is_admin)
  select u.id, coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)), new.is_admin
  from auth.users u where lower(u.email) = lower(new.email)
  on conflict (user_id) do update set is_admin = excluded.is_admin
    where members.user_id is distinct from auth.uid(); -- re-inviting yourself never demotes you
  return new;
end $$;
create trigger on_invite after insert or update on invites for each row execute function invite_added();

create function invite_removed() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from members
  where user_id in (select u.id from auth.users u where lower(u.email) = lower(old.email))
    and user_id is distinct from auth.uid();
  return old;
end $$;
create trigger on_uninvite after delete on invites for each row execute function invite_removed();

-- Anyone who signed in before being invited and is already on the invite list joins now.
insert into members (user_id, name, is_admin)
select u.id, coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)), i.is_admin
from auth.users u join invites i on lower(i.email) = lower(u.email)
on conflict (user_id) do nothing;
