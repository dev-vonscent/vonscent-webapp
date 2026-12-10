-- Хэрэглэгч хориглох (profiles.is_blocked, 0014)-ыг Supabase Auth-д хэрэгжүүлэх.
--
-- Өмнө нь is_blocked нь зөвхөн админы badge байсан — хаана ч шалгагддаггүй
-- тул хориглосон хэрэглэгч нэвтэрсэн хэвээр, дахин нэвтэрч ч чаддаг байв.
-- Одоо is_blocked өөрчлөгдөхөд:
--   true  → auth.users.banned_until (GoTrue нэвтрэлт, token refresh-ийг
--           татгалзана) + auth.sessions устгана (refresh token хүчингүй;
--           getUser() тэр дороо сессгүй гэж хариулна);
--   false → banned_until цэвэрлэнэ.
-- Trigger тул ямар ч замаар (админы route, SQL) бичсэн ч ажиллана.
--
-- banned_until-д 'infinity' биш 100 жил: GoTrue (Go) infinity-г уншиж чадахгүй
-- (`ban_duration: "876000h"` ч мөн адил ойролцоо утга бичдэг).

create or replace function public.sync_profile_block_to_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_blocked then
    update auth.users
       set banned_until = now() + interval '100 years'
     where id = new.id;
    delete from auth.sessions where user_id = new.id;
  else
    update auth.users set banned_until = null where id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_profile_block_to_auth() from public, anon, authenticated;

drop trigger if exists profiles_sync_block_to_auth on public.profiles;
create trigger profiles_sync_block_to_auth
  after update of is_blocked on public.profiles
  for each row
  when (old.is_blocked is distinct from new.is_blocked)
  execute function public.sync_profile_block_to_auth();

-- Одоо хориглогдсон байгаа хэрэглэгчид.
update auth.users u
   set banned_until = now() + interval '100 years'
  from public.profiles p
 where p.id = u.id and p.is_blocked;

delete from auth.sessions s
 using public.profiles p
 where p.id = s.user_id and p.is_blocked;
