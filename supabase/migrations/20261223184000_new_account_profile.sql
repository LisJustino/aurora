-- O app oferece oito opções de gênero e a coluna só aceitava cinco: escolher uma das outras impedia salvar a conta.
alter table public.profiles drop constraint profiles_sex_check;
alter table public.profiles add constraint profiles_sex_check
  check (sex is null or sex in ('', 'f', 'm', 'mtf', 'ftm', 'trav', 'nb', 'o', 'n'));

-- O perfil criado junto com a conta. Idade mínima de 16 anos, como nos Termos, e mensagens com acento.
create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  metadata_name text := metadata ->> 'name';
  metadata_preferred_name text := metadata ->> 'preferred_name';
  metadata_sex text := metadata ->> 'sex';
  metadata_age text := metadata ->> 'age';
  profile_age smallint;
begin
  if metadata ? 'name' and jsonb_typeof(metadata -> 'name') <> 'string' then
    raise exception 'O nome do perfil é inválido';
  end if;
  if metadata ? 'preferred_name' and jsonb_typeof(metadata -> 'preferred_name') <> 'string' then
    raise exception 'O nome preferido do perfil é inválido';
  end if;
  if metadata_sex is not null
    and (jsonb_typeof(metadata -> 'sex') <> 'string'
      or metadata_sex not in ('', 'f', 'm', 'mtf', 'ftm', 'trav', 'nb', 'o', 'n')) then
    raise exception 'A identidade de gênero do perfil é inválida';
  end if;
  if metadata_age is not null then
    if jsonb_typeof(metadata -> 'age') <> 'number' or metadata_age !~ '^[0-9]{1,3}$' then
      raise exception 'A idade do perfil é inválida';
    end if;
    profile_age := metadata_age::smallint;
    if profile_age < 16 or profile_age > 120 then
      raise exception 'A idade do perfil é inválida';
    end if;
  end if;

  insert into public.profiles (user_id, display_name, preferred_name, sex, age)
  values (
    new.id,
    left(btrim(coalesce(metadata_name, '')), 50),
    left(btrim(coalesce(metadata_preferred_name, metadata_name, '')), 50),
    nullif(metadata_sex, ''),
    profile_age
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;
