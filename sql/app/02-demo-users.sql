-- Demo data: mark the HR demo user as staff and give the new hires fake names.
-- Create the users first (Authentication -> Users -> Add user -> Create new user,
-- "Auto confirm user" on). Change the emails if you used others.
insert into public.doc_box_staff (user_id)
select id from auth.users where email = 'demo-hr@example.com'
on conflict do nothing;

insert into public.doc_box_people (user_id, display_name)
select id, case email
  when 'demo-newhire@example.com'  then '山田 花子（サンプル）'
  when 'demo-newhire2@example.com' then '佐藤 一郎（サンプル）'
end
from auth.users
where email in ('demo-newhire@example.com', 'demo-newhire2@example.com')
on conflict (user_id) do update set display_name = excluded.display_name;

select p.display_name, u.email from public.doc_box_people p join auth.users u on u.id = p.user_id;
