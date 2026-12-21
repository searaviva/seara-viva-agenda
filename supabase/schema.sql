-- =====================================================================
--  SEARA VIVA — AGENDA ANUAL
--  Banco, permissões (RLS), aprovação de choques, histórico e calendário
--  Idempotente: pode rodar de novo.
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. QUEM PODE ENTRAR E O QUE PODE FAZER
--    pastor = tudo + acessos · admin = edita tudo e aprova
--    lider  = edita só os departamentos em deps · leitor = só vê
-- ---------------------------------------------------------------------
create table if not exists public.perfis (
  email     text primary key check (email = lower(email)),
  nome      text,
  papel     text not null default 'lider' check (papel in ('pastor','admin','lider','leitor')),
  deps      text[] not null default '{}',
  criado_em timestamptz not null default now()
);

create or replace function public.meu_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt()->>'email','')) $$;

create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as $$
  select papel from public.perfis where email = public.meu_email() $$;

create or replace function public.is_pastor() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() = 'pastor', false) $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() in ('pastor','admin'), false) $$;

create or replace function public.tem_acesso() returns boolean
language sql stable security definer set search_path = public as $$
  select public.meu_papel() is not null $$;

create or replace function public.pode_dep(d text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.perfis where email = public.meu_email() and d = any(deps)) $$;

-- ---------------------------------------------------------------------
-- 2. EVENTOS
-- ---------------------------------------------------------------------
create table if not exists public.eventos (
  id             text primary key default replace(gen_random_uuid()::text,'-',''),
  dep            text not null,
  titulo         text not null,
  data           date,
  data_fim       date,
  dia_todo       boolean not null default false,
  inicio         text check (inicio ~ '^\d{2}:\d{2}$'),
  fim            text check (fim ~ '^\d{2}:\d{2}$'),
  local          text,
  obs            text,
  status         text not null default 'confirmado'
                 check (status in ('confirmado','pendente','recusado','a_definir')),
  alerta         text,
  serie          text,
  proposta       jsonb,
  liberados      text[] not null default '{}',
  motivo_recusa  text,
  ultima_recusa  jsonb,
  criado_por     text,
  criado_em      timestamptz not null default now(),
  atualizado_por text,
  atualizado_em  timestamptz not null default now(),
  aprovado_por   text
);
create index if not exists eventos_data_idx on public.eventos (data);
create index if not exists eventos_dep_idx  on public.eventos (dep);

-- ---------------------------------------------------------------------
-- 3. REGRA DE CHOQUE (mesma do app)
--    mesmo local, ou "Toda Igreja" com qualquer espaço da sede,
--    horários que se sobrepõem, departamentos diferentes.
--    Externo e Online nunca chocam.
-- ---------------------------------------------------------------------
create or replace function public.ag_min(t text) returns int
language sql immutable as $$ select split_part(t,':',1)::int*60 + split_part(t,':',2)::int $$;

create or replace function public.ag_ini(dia_todo boolean, inicio text) returns int
language sql immutable as $$
  select case when dia_todo or inicio is null then 0 else public.ag_min(inicio) end $$;

create or replace function public.ag_fim(dia_todo boolean, inicio text, fim text) returns int
language sql immutable as $$
  select case
    when dia_todo or inicio is null then 1440
    when fim is null then public.ag_min(inicio) + 120
    when public.ag_min(fim) <= public.ag_min(inicio) then 1440
    else public.ag_min(fim) end $$;

create or replace function public.ag_lugar_choca(a text, b text) returns boolean
language sql immutable as $$
  select coalesce(a,'') like 'Seara Viva%' and coalesce(b,'') like 'Seara Viva%'
     and (a = b or a like '%Toda Igreja%' or b like '%Toda Igreja%') $$;

create or replace function public.ag_conflitos(e public.eventos)
returns setof public.eventos
language sql stable security definer set search_path = public as $$
  select o.* from public.eventos o
   where o.id <> e.id and o.dep <> e.dep
     and o.status in ('confirmado','pendente')
     and e.data is not null and o.data is not null
     and o.data <= coalesce(e.data_fim, e.data)
     and e.data <= coalesce(o.data_fim, o.data)
     and public.ag_lugar_choca(e.local, o.local)
     and not (o.id = any(e.liberados) or e.id = any(o.liberados))
     and ( e.data_fim is not null or o.data_fim is not null
        or ( public.ag_ini(e.dia_todo,e.inicio) < public.ag_fim(o.dia_todo,o.inicio,o.fim)
         and public.ag_ini(o.dia_todo,o.inicio) < public.ag_fim(e.dia_todo,e.inicio,e.fim) ) ) $$;

-- ---------------------------------------------------------------------
-- 4. GUARDA: o banco decide se precisa de aprovação.
--    Líder com choque: evento novo vira "pendente"; alteração de evento
--    confirmado vira "proposta" e o original fica valendo até aprovar.
--    Líder não mexe em status, liberações nem aprovações.
-- ---------------------------------------------------------------------
create or replace function public.ag_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  em  text := public.meu_email();
  adm boolean;
  muda boolean;
  choque boolean;
begin
  if em = '' then return new; end if;           -- carga feita pelo sistema
  adm := public.is_admin();
  new.atualizado_em := now();
  new.atualizado_por := em;
  if tg_op = 'INSERT' then
    new.criado_por := em; new.criado_em := now();
  end if;

  if adm then
    if new.data is null then new.status := 'a_definir';
    elsif new.status = 'a_definir' then new.status := 'confirmado'; end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.liberados := '{}'; new.aprovado_por := null; new.proposta := null;
    new.motivo_recusa := null; new.ultima_recusa := null;
    if new.data is null then new.status := 'a_definir';
    else
      select exists(select 1 from public.ag_conflitos(new)) into choque;
      new.status := case when choque then 'pendente' else 'confirmado' end;
    end if;
    return new;
  end if;

  -- UPDATE feito por líder
  new.liberados := old.liberados; new.aprovado_por := old.aprovado_por;
  new.motivo_recusa := old.motivo_recusa; new.ultima_recusa := old.ultima_recusa;
  new.criado_por := old.criado_por; new.criado_em := old.criado_em;
  muda := (new.dep,new.titulo,new.data,new.data_fim,new.dia_todo,new.inicio,new.fim,new.local,new.obs)
          is distinct from
          (old.dep,old.titulo,old.data,old.data_fim,old.dia_todo,old.inicio,old.fim,old.local,old.obs);
  if not muda then
    new.status := old.status; new.proposta := old.proposta;
    if new.alerta is not null then new.alerta := old.alerta; end if;  -- só pode limpar
    return new;
  end if;

  new.alerta := null;
  if new.data is null then new.status := 'a_definir'; new.proposta := null; return new; end if;
  select exists(select 1 from public.ag_conflitos(new)) into choque;
  if choque and old.status = 'confirmado' then
    new.proposta := jsonb_build_object('dep',new.dep,'titulo',new.titulo,'data',new.data,
      'data_fim',new.data_fim,'dia_todo',new.dia_todo,'inicio',new.inicio,'fim',new.fim,
      'local',new.local,'obs',new.obs,'por',em,'em',now());
    new.dep := old.dep; new.titulo := old.titulo; new.data := old.data; new.data_fim := old.data_fim;
    new.dia_todo := old.dia_todo; new.inicio := old.inicio; new.fim := old.fim;
    new.local := old.local; new.obs := old.obs; new.alerta := old.alerta;
    new.status := 'confirmado';
  elsif choque then
    new.status := 'pendente'; new.proposta := null;
  else
    new.status := 'confirmado'; new.proposta := null;
  end if;
  return new;
end $$;

drop trigger if exists eventos_guarda on public.eventos;
create trigger eventos_guarda before insert or update on public.eventos
  for each row execute function public.ag_guarda();

-- ---------------------------------------------------------------------
-- 5. HISTÓRICO — gravado pelo próprio banco. Ninguém edita nem apaga.
-- ---------------------------------------------------------------------
create table if not exists public.historico (
  id        bigserial primary key,
  quando    timestamptz not null default now(),
  quem      text,
  acao      text not null,
  evento_id text,
  titulo    text,
  dep       text,
  mudancas  jsonb,
  motivo    text
);
create index if not exists historico_quando_idx on public.historico (quando desc);

create or replace function public.ag_difs(a jsonb, b jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_array(r.rot, nullif(a->r.k,'null'::jsonb), nullif(b->r.k,'null'::jsonb))), '[]'::jsonb)
    from (values ('titulo','Evento'),('dep','Departamento'),('data','Data'),('data_fim','Até'),
                 ('inicio','Início'),('fim','Término'),('local','Local'),('obs','Observação'),
                 ('dia_todo','Dia todo')) r(k,rot)
   where nullif(a->r.k,'null'::jsonb) is distinct from nullif(b->r.k,'null'::jsonb) $$;

create or replace function public.ag_audita() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  acao text := nullif(current_setting('ag.acao', true), '');
  motivo text := nullif(current_setting('ag.motivo', true), '');
  quem text := coalesce(nullif(public.meu_email(),''), nullif(current_setting('ag.quem', true),''), 'sistema');
  jo jsonb; jn jsonb; dif jsonb := null; ev public.eventos;
begin
  if acao = '__silencio' then return null; end if;
  if tg_op = 'DELETE' then
    ev := old; jo := to_jsonb(old); dif := public.ag_difs(jo, '{}'::jsonb);
    acao := coalesce(acao, 'excluiu');
  elsif tg_op = 'INSERT' then
    ev := new; jn := to_jsonb(new);
    dif := public.ag_difs('{}'::jsonb, jn) ;
    acao := coalesce(acao, case when new.status = 'pendente' then 'pediu aprovação para criar' else 'criou' end);
  else
    ev := new; jo := to_jsonb(old); jn := to_jsonb(new);
    if acao is null then
      if new.proposta is not null and new.proposta is distinct from old.proposta then
        acao := 'pediu aprovação para alterar'; dif := public.ag_difs(jo, new.proposta);
      elsif public.ag_difs(jo, jn) <> '[]'::jsonb then
        acao := case when new.status = 'pendente' then 'pediu aprovação para alterar' else 'alterou' end;
        dif := public.ag_difs(jo, jn);
      elsif old.alerta is not null and new.alerta is null then
        acao := 'conferiu a data de';
      else
        return null;
      end if;
    else
      dif := nullif(public.ag_difs(jo, jn), '[]'::jsonb);
    end if;
  end if;
  insert into public.historico (quem, acao, evento_id, titulo, dep, mudancas, motivo)
       values (quem, acao, ev.id, ev.titulo, ev.dep, dif, motivo);
  return null;
end $$;

drop trigger if exists eventos_audita on public.eventos;
create trigger eventos_audita after insert or update or delete on public.eventos
  for each row execute function public.ag_audita();

-- ---------------------------------------------------------------------
-- 6. AÇÕES DO PASTOR / ADMINISTRAÇÃO
-- ---------------------------------------------------------------------
create or replace function public.ag_aprovar(p_id text) returns public.eventos
language plpgsql security definer set search_path = public as $$
declare e public.eventos; p jsonb; libs text[];
begin
  if not public.is_admin() then raise exception 'Somente o pastor ou a administração aprovam.'; end if;
  select * into e from public.eventos where id = p_id for update;
  if not found then raise exception 'Evento não encontrado.'; end if;
  if e.proposta is not null then
    p := e.proposta;
    e.dep := p->>'dep'; e.titulo := p->>'titulo'; e.data := (p->>'data')::date;
    e.data_fim := (p->>'data_fim')::date; e.dia_todo := coalesce((p->>'dia_todo')::boolean,false);
    e.inicio := p->>'inicio'; e.fim := p->>'fim'; e.local := p->>'local'; e.obs := p->>'obs';
    perform set_config('ag.acao','aprovou a alteração de', true);
  else
    perform set_config('ag.acao','aprovou', true);
  end if;
  select coalesce(array_agg(c.id), '{}') into libs from public.ag_conflitos(e) c;
  update public.eventos set dep=e.dep, titulo=e.titulo, data=e.data, data_fim=e.data_fim,
         dia_todo=e.dia_todo, inicio=e.inicio, fim=e.fim, local=e.local, obs=e.obs,
         proposta=null, ultima_recusa=null, status='confirmado', aprovado_por=public.meu_email(),
         liberados=(select array(select distinct unnest(e.liberados || libs)))
   where id = p_id returning * into e;
  perform set_config('ag.acao','', true);
  return e;
end $$;

create or replace function public.ag_recusar(p_id text, p_motivo text) returns public.eventos
language plpgsql security definer set search_path = public as $$
declare e public.eventos;
begin
  if not public.is_admin() then raise exception 'Somente o pastor ou a administração recusam.'; end if;
  select * into e from public.eventos where id = p_id;
  if not found then raise exception 'Evento não encontrado.'; end if;
  perform set_config('ag.motivo', coalesce(p_motivo,''), true);
  if e.proposta is not null then
    perform set_config('ag.acao','recusou a alteração de', true);
    update public.eventos set proposta=null,
           ultima_recusa=jsonb_build_object('motivo',p_motivo,'em',now())
     where id = p_id returning * into e;
  else
    perform set_config('ag.acao','recusou', true);
    update public.eventos set status='recusado', motivo_recusa=p_motivo where id = p_id returning * into e;
  end if;
  perform set_config('ag.acao','', true); perform set_config('ag.motivo','', true);
  return e;
end $$;

-- libera um ou vários choques: pares "idA|idB"
create or replace function public.ag_liberar(p_pares text[]) returns int
language plpgsql security definer set search_path = public as $$
declare par text; a text; b text; n int := 0; ta text; tb text;
begin
  if not public.is_admin() then raise exception 'Somente o pastor ou a administração liberam choques.'; end if;
  perform set_config('ag.acao','__silencio', true);
  foreach par in array p_pares loop
    a := split_part(par,'|',1); b := split_part(par,'|',2);
    update public.eventos set liberados = array(select distinct unnest(liberados || array[b])) where id = a;
    n := n + 1;
  end loop;
  perform set_config('ag.acao','', true);
  select titulo into ta from public.eventos where id = split_part(p_pares[1],'|',1);
  select titulo into tb from public.eventos where id = split_part(p_pares[1],'|',2);
  insert into public.historico (quem, acao, titulo, evento_id)
       values (public.meu_email(), 'liberou '||n||' choque(s) entre', coalesce(ta,'')||' e '||coalesce(tb,''), split_part(p_pares[1],'|',1));
  return n;
end $$;

-- nomes para exibir no histórico (só para quem tem acesso)
create or replace function public.ag_nomes() returns table(email text, nome text)
language sql stable security definer set search_path = public as $$
  select p.email, p.nome from public.perfis p where public.tem_acesso() $$;

-- ---------------------------------------------------------------------
-- 7. PEDIDOS DE ACESSO
-- ---------------------------------------------------------------------
create table if not exists public.pedidos (
  email  text primary key default public.meu_email(),
  nome   text not null,
  deps   text[] not null default '{}',
  msg    text,
  quando timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 8. LINKS DE CALENDÁRIO (um por pessoa, revogável)
-- ---------------------------------------------------------------------
create table if not exists public.links_calendario (
  token         text primary key default encode(gen_random_bytes(18),'hex'),
  nome          text not null,
  email         text,
  deps          text[] not null default '{}',     -- vazio = todos os departamentos
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  criado_por    text default public.meu_email(),
  ultimo_acesso timestamptz,
  acessos       int not null default 0
);

-- o que o celular lê pelo link (sem login)
create or replace function public.ag_feed(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.links_calendario;
begin
  select * into l from public.links_calendario where token = p_token;
  if not found or not l.ativo then return jsonb_build_object('ok', false); end if;
  update public.links_calendario set ultimo_acesso = now(), acessos = acessos + 1 where token = p_token;
  return jsonb_build_object('ok', true, 'nome', l.nome, 'deps', l.deps,
    'eventos', coalesce((select jsonb_agg(jsonb_build_object(
        'id',e.id,'dep',e.dep,'titulo',e.titulo,'data',e.data,'data_fim',e.data_fim,
        'dia_todo',e.dia_todo,'inicio',e.inicio,'fim',e.fim,'local',e.local,'obs',e.obs,
        'atualizado_em',e.atualizado_em) order by e.data, e.inicio)
      from public.eventos e
     where e.status = 'confirmado' and e.data is not null
       and e.data >= (date_trunc('year', now()) - interval '1 year')::date
       and (cardinality(l.deps) = 0 or e.dep = any(l.deps))), '[]'::jsonb));
end $$;

create or replace function public.ag_ping() returns text
language sql stable security definer set search_path = public as $$
  select 'ok ' || count(*) from public.eventos $$;

-- ---------------------------------------------------------------------
-- 9. SEGURANÇA LINHA A LINHA
-- ---------------------------------------------------------------------
alter table public.perfis           enable row level security;
alter table public.eventos          enable row level security;
alter table public.historico        enable row level security;
alter table public.pedidos          enable row level security;
alter table public.links_calendario enable row level security;

drop policy if exists perfis_ler on public.perfis;
create policy perfis_ler on public.perfis for select to authenticated
  using (email = public.meu_email() or public.is_admin());
drop policy if exists perfis_pastor on public.perfis;
create policy perfis_pastor on public.perfis for all to authenticated
  using (public.is_pastor()) with check (public.is_pastor());

drop policy if exists eventos_ler on public.eventos;
create policy eventos_ler on public.eventos for select to authenticated using (public.tem_acesso());
drop policy if exists eventos_criar on public.eventos;
create policy eventos_criar on public.eventos for insert to authenticated with check (public.pode_dep(dep));
drop policy if exists eventos_alterar on public.eventos;
create policy eventos_alterar on public.eventos for update to authenticated
  using (public.pode_dep(dep)) with check (public.pode_dep(dep));
drop policy if exists eventos_apagar on public.eventos;
create policy eventos_apagar on public.eventos for delete to authenticated using (public.pode_dep(dep));

drop policy if exists historico_ler on public.historico;
create policy historico_ler on public.historico for select to authenticated using (public.tem_acesso());

drop policy if exists pedidos_meu on public.pedidos;
create policy pedidos_meu on public.pedidos for insert to authenticated
  with check (email = public.meu_email());
drop policy if exists pedidos_ler on public.pedidos;
create policy pedidos_ler on public.pedidos for select to authenticated
  using (email = public.meu_email() or public.is_pastor());
drop policy if exists pedidos_apagar on public.pedidos;
create policy pedidos_apagar on public.pedidos for delete to authenticated using (public.is_pastor());

drop policy if exists links_pastor on public.links_calendario;
create policy links_pastor on public.links_calendario for all to authenticated
  using (public.is_pastor()) with check (public.is_pastor());
drop policy if exists links_meu on public.links_calendario;
create policy links_meu on public.links_calendario for select to authenticated
  using (email = public.meu_email());

-- histórico de acessos
create or replace function public.ag_audita_perfis() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.historico (quem, acao, titulo) values (coalesce(nullif(public.meu_email(),''),'sistema'), 'removeu o acesso de', coalesce(old.nome, old.email));
    return null;
  end if;
  insert into public.historico (quem, acao, titulo, motivo)
       values (coalesce(nullif(public.meu_email(),''),'sistema'), 'definiu acesso para', coalesce(new.nome,new.email),
               new.papel || case when cardinality(new.deps) > 0 then ': ' || array_to_string(new.deps, ', ') else '' end);
  return null;
end $$;
drop trigger if exists perfis_audita on public.perfis;
create trigger perfis_audita after insert or update or delete on public.perfis
  for each row execute function public.ag_audita_perfis();

-- funções: quem pode chamar
revoke all on function public.ag_feed(text) from public;
grant execute on function public.ag_feed(text) to anon, authenticated;
grant execute on function public.ag_ping() to anon, authenticated;
revoke execute on function public.ag_aprovar(text), public.ag_recusar(text,text), public.ag_liberar(text[]) from anon;
revoke execute on function public.ag_conflitos(public.eventos) from anon;

-- tempo real
do $$ begin
  begin alter publication supabase_realtime add table public.eventos; exception when others then null; end;
  begin alter publication supabase_realtime add table public.historico; exception when others then null; end;
  begin alter publication supabase_realtime add table public.perfis; exception when others then null; end;
  begin alter publication supabase_realtime add table public.pedidos; exception when others then null; end;
end $$;

-- pastor
-- primeiro acesso: cadastre o e-mail do pastor (rodar uma vez no SQL Editor do Supabase)
-- insert into public.perfis (email, nome, papel) values ('email-do-pastor@exemplo.com', 'Pastor', 'pastor');

-- ---------------------------------------------------------------------
-- 10. ENDURECIMENTO (alertas do Supabase)
-- ---------------------------------------------------------------------
alter function public.meu_email() set search_path = public;
alter function public.ag_min(text) set search_path = public;
alter function public.ag_ini(boolean, text) set search_path = public;
alter function public.ag_fim(boolean, text, text) set search_path = public;
alter function public.ag_lugar_choca(text, text) set search_path = public;
alter function public.ag_difs(jsonb, jsonb) set search_path = public;
revoke execute on function public.meu_papel(), public.is_pastor(), public.is_admin(), public.tem_acesso(),
  public.pode_dep(text), public.ag_conflitos(public.eventos), public.ag_guarda(), public.ag_audita(),
  public.ag_audita_perfis(), public.ag_aprovar(text), public.ag_recusar(text,text), public.ag_liberar(text[]),
  public.ag_nomes() from public, anon;
revoke execute on function public.ag_guarda(), public.ag_audita(), public.ag_audita_perfis(),
  public.ag_conflitos(public.eventos) from authenticated;
grant execute on function public.ag_feed(text), public.ag_ping() to anon, authenticated;
