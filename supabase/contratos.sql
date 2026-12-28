-- Contratos do 9º Encontro de Casais 2027 (Ministério Seara Viva)
-- Tabelas com prefixo ct_ no schema public. Ninguém anônimo lê tabelas:
-- o casal só acessa o próprio contrato pelas funções ct_* com o token do link.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tabelas
create table if not exists public.ct_admins (
  email text primary key,
  nome  text,
  criado_em timestamptz not null default now()
);

create table if not exists public.ct_config (
  id int primary key default 1 check (id = 1),
  evento text not null default '9º Encontro de Casais 2027',
  contrato_versao text not null default 'v1 · 28/12/2026',
  vagas int not null default 60,
  cortesias int not null default 2,
  meta int not null default 58,
  valor_total numeric(10,2) not null default 3729.00,
  parcela_11x numeric(10,2) not null default 339.00,
  quitacao_ate date not null default '2027-11-20',
  limite_11x date not null default '2027-01-31',
  org_nome text not null default 'Pr. Manoel Lopes Cançado Junior',
  org_cargo text not null default 'Pastor presidente',
  org_assinatura text,            -- PNG (data URL)
  org_assinado_em timestamptz,
  org_assinado_por text,
  t1_nome text, t1_cpf text, t1_assinatura text, t1_assinado_em timestamptz,
  t2_nome text, t2_cpf text, t2_assinatura text, t2_assinado_em timestamptz,
  atualizado_em timestamptz not null default now()
);
insert into public.ct_config (id) values (1) on conflict do nothing;

create table if not exists public.ct_casais (
  id uuid primary key default gen_random_uuid(),
  numero int generated always as identity,
  token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  nome text not null,                       -- como aparece na lista
  convidado_por text,
  foi_2026 boolean,
  obs text,
  situacao text not null default 'nao_iniciado'
    check (situacao in ('nao_iniciado','preenchendo','aguardando_assinatura','assinado','cancelado')),
  dados jsonb not null default '{}'::jsonb,       -- ficha (esposo, esposa, casal)
  pagamento jsonb not null default '{}'::jsonb,   -- forma escolhida
  etapa int not null default 0,
  doc_hash text,
  congelado_em timestamptz,
  data_contrato date,
  codigo text unique,
  assinado_em timestamptz,
  primeiro_acesso timestamptz,
  ultimo_acesso timestamptz,
  cancelado_motivo text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.ct_assinaturas (
  id bigint generated always as identity primary key,
  casal_id uuid not null references public.ct_casais(id) on delete cascade,
  papel text not null check (papel in ('esposo','esposa')),
  nome text not null,
  cpf text not null,
  imagem text not null,              -- PNG (data URL) da assinatura desenhada
  ip text,
  navegador text,
  doc_hash text not null,
  assinado_em timestamptz not null default now(),
  unique (casal_id, papel)
);

create table if not exists public.ct_historico (
  id bigint generated always as identity primary key,
  casal_id uuid references public.ct_casais(id) on delete cascade,
  acao text not null,
  detalhe text,
  ip text,
  quem text,
  em timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers
create or replace function public.ct_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ct_admins
                 where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function public.ct_ip() returns text
language sql stable as $$
  select split_part(coalesce(
    nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for',
    nullif(current_setting('request.headers', true), '')::json ->> 'x-real-ip', ''), ',', 1);
$$;

create or replace function public.ct_ua() returns text
language sql stable as $$
  select left(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', ''), 300);
$$;

create or replace function public.ct_so_digitos(t text) returns text
language sql immutable as $$ select regexp_replace(coalesce(t,''), '\D', '', 'g'); $$;

create or replace function public.ct_cpf_valido(t text) returns boolean
language plpgsql immutable as $$
declare d text := public.ct_so_digitos(t); s int; r int; i int;
begin
  if length(d) <> 11 or d ~ '^(\d)\1{10}$' then return false; end if;
  s := 0; for i in 1..9 loop s := s + substr(d,i,1)::int * (11 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  if r <> substr(d,10,1)::int then return false; end if;
  s := 0; for i in 1..10 loop s := s + substr(d,i,1)::int * (12 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  return r = substr(d,11,1)::int;
end $$;

create or replace function public.ct_hoje() returns date
language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date; $$;

-- Lista do que falta preencher (validação final no servidor)
create or replace function public.ct_pendencias(d jsonb, p jsonb) returns text[]
language plpgsql stable as $$
declare
  falta text[] := '{}';
  q text; rotulo text; v text; c record;
  cfg public.ct_config;
begin
  select * into cfg from public.ct_config where id = 1;
  foreach q in array array['esposo','esposa'] loop
    rotulo := case q when 'esposo' then 'Esposo' else 'Esposa' end;
    for c in select * from (values
        ('nome','nome completo'),('cpf','CPF'),('rg','RG'),('rg_orgao','órgão emissor do RG'),
        ('nascimento','data de nascimento'),('celular','celular'),('email','e-mail'),
        ('camiseta','tamanho da camiseta'),('calcado','tamanho do calçado'),('restricao','restrição alimentar / saúde')
      ) as t(k, r) loop
      v := btrim(coalesce(d -> q ->> c.k, ''));
      if v = '' then falta := falta || (rotulo || ': ' || c.r); end if;
    end loop;
    if coalesce(d -> q ->> 'cpf','') <> '' and not public.ct_cpf_valido(d -> q ->> 'cpf') then
      falta := falta || (rotulo || ': CPF inválido');
    end if;
  end loop;
  if public.ct_so_digitos(d -> 'esposo' ->> 'cpf') <> '' and
     public.ct_so_digitos(d -> 'esposo' ->> 'cpf') = public.ct_so_digitos(d -> 'esposa' ->> 'cpf') then
    falta := falta || 'Os CPFs do esposo e da esposa são iguais'::text;
  end if;
  for c in select * from (values
      ('cep','CEP'),('logradouro','endereço'),('numero','número do endereço'),('bairro','bairro'),
      ('cidade','cidade'),('uf','UF'),('casamento','data de casamento'),('membro','membro da Seara Viva'),
      ('convidado_por','convidado por'),('emerg_nome','contato de emergência: nome'),
      ('emerg_parentesco','contato de emergência: parentesco'),('emerg_tel','contato de emergência: telefone'),
      ('imagem','autorização de uso de imagem')
    ) as t(k, r) loop
    v := btrim(coalesce(d -> 'casal' ->> c.k, ''));
    if v = '' then falta := falta || ('Dados do casal: ' || c.r); end if;
  end loop;
  if d -> 'casal' ->> 'membro' = 'nao' and btrim(coalesce(d -> 'casal' ->> 'igreja','')) = '' then
    falta := falta || 'Dados do casal: igreja que frequenta'::text;
  end if;
  -- pagamento
  if coalesce(p ->> 'forma','') = '' then
    falta := falta || 'Forma de pagamento'::text;
  elsif p ->> 'forma' = 'avista' then
    if coalesce(p ->> 'data_avista','') = '' then falta := falta || 'Pagamento: data do pagamento à vista'::text;
    elsif (p ->> 'data_avista')::date > cfg.quitacao_ate then falta := falta || 'Pagamento: a data à vista deve ser até 20/11/2027'::text;
    end if;
  elsif p ->> 'forma' = '11x' then
    if coalesce(p ->> 'dia','') = '' then falta := falta || 'Pagamento: dia do vencimento'::text; end if;
  elsif p ->> 'forma' = 'outra' then
    if coalesce(p ->> 'parcelas','') = '' then falta := falta || 'Pagamento: número de parcelas'::text; end if;
    if coalesce(p ->> 'mes_inicio','') = '' then falta := falta || 'Pagamento: mês da 1ª parcela'::text; end if;
    if coalesce(p ->> 'dia','') = '' then falta := falta || 'Pagamento: dia do vencimento'::text; end if;
  end if;
  return falta;
end $$;

-- ---------------------------------------------------------------- RLS
alter table public.ct_admins enable row level security;
alter table public.ct_config enable row level security;
alter table public.ct_casais enable row level security;
alter table public.ct_assinaturas enable row level security;
alter table public.ct_historico enable row level security;

drop policy if exists ct_admins_admin on public.ct_admins;
create policy ct_admins_admin on public.ct_admins for select to authenticated using (public.ct_is_admin());
drop policy if exists ct_config_admin on public.ct_config;
create policy ct_config_admin on public.ct_config for all to authenticated using (public.ct_is_admin()) with check (public.ct_is_admin());
drop policy if exists ct_casais_admin on public.ct_casais;
create policy ct_casais_admin on public.ct_casais for all to authenticated using (public.ct_is_admin()) with check (public.ct_is_admin());
drop policy if exists ct_assin_admin on public.ct_assinaturas;
create policy ct_assin_admin on public.ct_assinaturas for select to authenticated using (public.ct_is_admin());
drop policy if exists ct_hist_admin on public.ct_historico;
create policy ct_hist_admin on public.ct_historico for select to authenticated using (public.ct_is_admin());

revoke all on public.ct_admins, public.ct_config, public.ct_casais, public.ct_assinaturas, public.ct_historico from anon;

-- ---------------------------------------------------------------- funções do casal (token)
create or replace function public.ct__json(c public.ct_casais) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nome', c.nome, 'numero', c.numero, 'convidado_por', c.convidado_por,
    'situacao', c.situacao, 'dados', c.dados, 'pagamento', c.pagamento, 'etapa', c.etapa,
    'doc_hash', c.doc_hash, 'data_contrato', c.data_contrato, 'codigo', c.codigo,
    'assinado_em', c.assinado_em, 'hoje', public.ct_hoje(),
    'assinaturas', coalesce((select jsonb_object_agg(a.papel, jsonb_build_object(
        'nome', a.nome, 'cpf', a.cpf, 'imagem', a.imagem, 'ip', a.ip, 'assinado_em', a.assinado_em, 'doc_hash', a.doc_hash))
      from public.ct_assinaturas a where a.casal_id = c.id), '{}'::jsonb),
    'config', (select jsonb_build_object(
        'evento', f.evento, 'contrato_versao', f.contrato_versao, 'valor_total', f.valor_total,
        'parcela_11x', f.parcela_11x, 'quitacao_ate', f.quitacao_ate, 'limite_11x', f.limite_11x,
        'org_nome', f.org_nome, 'org_cargo', f.org_cargo, 'org_assinatura', f.org_assinatura,
        'org_assinado_em', f.org_assinado_em,
        't1_nome', f.t1_nome, 't1_cpf', f.t1_cpf, 't1_assinatura', f.t1_assinatura, 't1_assinado_em', f.t1_assinado_em,
        't2_nome', f.t2_nome, 't2_cpf', f.t2_cpf, 't2_assinatura', f.t2_assinatura, 't2_assinado_em', f.t2_assinado_em)
      from public.ct_config f where f.id = 1)
  );
$$;

create or replace function public.ct_abrir(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.ct_casais;
begin
  select * into c from public.ct_casais where token = p_token;
  if not found then raise exception 'LINK_INVALIDO'; end if;
  if c.situacao = 'cancelado' then raise exception 'CANCELADO'; end if;
  if c.primeiro_acesso is null then
    insert into public.ct_historico (casal_id, acao, ip) values (c.id, 'Abriu o link pela primeira vez', public.ct_ip());
  end if;
  update public.ct_casais set ultimo_acesso = now(), primeiro_acesso = coalesce(primeiro_acesso, now())
    where id = c.id returning * into c;
  return public.ct__json(c);
end $$;

create or replace function public.ct_salvar(p_token text, p_dados jsonb, p_pagamento jsonb, p_etapa int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.ct_casais;
begin
  select * into c from public.ct_casais where token = p_token for update;
  if not found then raise exception 'LINK_INVALIDO'; end if;
  if c.situacao in ('cancelado') then raise exception 'CANCELADO'; end if;
  if c.situacao in ('aguardando_assinatura','assinado') then raise exception 'TRAVADO'; end if;
  if pg_column_size(p_dados) > 60000 or pg_column_size(p_pagamento) > 5000 then raise exception 'DADOS_GRANDES'; end if;
  update public.ct_casais set
    dados = coalesce(p_dados, '{}'::jsonb), pagamento = coalesce(p_pagamento, '{}'::jsonb),
    etapa = greatest(etapa, coalesce(p_etapa, 0)),
    situacao = 'preenchendo', atualizado_em = now()
  where id = c.id returning * into c;
  return public.ct__json(c);
end $$;

-- Conclui o preenchimento: valida tudo e trava os dados para assinatura
create or replace function public.ct_concluir(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.ct_casais; falta text[]; f public.ct_config;
begin
  select * into c from public.ct_casais where token = p_token for update;
  if not found then raise exception 'LINK_INVALIDO'; end if;
  if c.situacao = 'cancelado' then raise exception 'CANCELADO'; end if;
  if c.situacao = 'assinado' then raise exception 'TRAVADO'; end if;
  select * into f from public.ct_config where id = 1;
  if f.org_assinatura is null then raise exception 'NAO_LIBERADO'; end if;
  falta := public.ct_pendencias(c.dados, c.pagamento);
  if array_length(falta, 1) > 0 then
    return jsonb_build_object('ok', false, 'pendencias', to_jsonb(falta));
  end if;
  update public.ct_casais set
    situacao = 'aguardando_assinatura', congelado_em = now(), atualizado_em = now(),
    doc_hash = encode(extensions.digest(f.contrato_versao || '|' || c.id::text || '|' || c.dados::text || '|' || c.pagamento::text, 'sha256'), 'hex')
  where id = c.id returning * into c;
  insert into public.ct_historico (casal_id, acao, ip) values (c.id, 'Concluiu o preenchimento', public.ct_ip());
  return jsonb_build_object('ok', true, 'contrato', public.ct__json(c));
end $$;

-- Volta para correção (apaga assinaturas parciais)
create or replace function public.ct_corrigir(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.ct_casais;
begin
  select * into c from public.ct_casais where token = p_token for update;
  if not found then raise exception 'LINK_INVALIDO'; end if;
  if c.situacao = 'assinado' then raise exception 'TRAVADO'; end if;
  if c.situacao = 'cancelado' then raise exception 'CANCELADO'; end if;
  delete from public.ct_assinaturas where casal_id = c.id;
  update public.ct_casais set situacao = 'preenchendo', doc_hash = null, congelado_em = null, atualizado_em = now()
    where id = c.id returning * into c;
  insert into public.ct_historico (casal_id, acao, ip) values (c.id, 'Voltou para corrigir os dados', public.ct_ip());
  return public.ct__json(c);
end $$;

create or replace function public.ct_assinar(p_token text, p_papel text, p_cpf text, p_imagem text, p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.ct_casais; n int; cod text;
begin
  select * into c from public.ct_casais where token = p_token for update;
  if not found then raise exception 'LINK_INVALIDO'; end if;
  if c.situacao <> 'aguardando_assinatura' then raise exception 'FORA_DE_ETAPA'; end if;
  if p_papel not in ('esposo','esposa') then raise exception 'PAPEL_INVALIDO'; end if;
  if p_hash is distinct from c.doc_hash then raise exception 'DOCUMENTO_ALTERADO'; end if;
  if public.ct_so_digitos(p_cpf) <> public.ct_so_digitos(c.dados -> p_papel ->> 'cpf') then raise exception 'CPF_NAO_CONFERE'; end if;
  if p_imagem is null or p_imagem not like 'data:image/png;base64,%' or length(p_imagem) < 1500 or length(p_imagem) > 400000 then
    raise exception 'ASSINATURA_INVALIDA';
  end if;
  insert into public.ct_assinaturas (casal_id, papel, nome, cpf, imagem, ip, navegador, doc_hash)
  values (c.id, p_papel, c.dados -> p_papel ->> 'nome', public.ct_so_digitos(p_cpf), p_imagem, public.ct_ip(), public.ct_ua(), c.doc_hash)
  on conflict (casal_id, papel) do update set imagem = excluded.imagem, ip = excluded.ip,
    navegador = excluded.navegador, assinado_em = now(), doc_hash = excluded.doc_hash;
  insert into public.ct_historico (casal_id, acao, detalhe, ip)
    values (c.id, 'Assinou', case p_papel when 'esposo' then 'Esposo' else 'Esposa' end, public.ct_ip());
  select count(*) into n from public.ct_assinaturas where casal_id = c.id;
  if n = 2 then
    loop
      cod := upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 4) || '-' || substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 4));
      exit when not exists (select 1 from public.ct_casais where codigo = cod);
    end loop;
    update public.ct_casais set situacao = 'assinado', assinado_em = now(), data_contrato = public.ct_hoje(),
      codigo = cod, atualizado_em = now() where id = c.id returning * into c;
    insert into public.ct_historico (casal_id, acao, ip) values (c.id, 'Contrato assinado pelo casal', public.ct_ip());
  else
    select * into c from public.ct_casais where id = c.id;
  end if;
  return public.ct__json(c);
end $$;

-- Verificação pública por código (sem dados pessoais)
create or replace function public.ct_verificar(p_codigo text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object(
      'valido', true, 'evento', (select evento from public.ct_config where id = 1),
      'casal', c.nome, 'data_contrato', c.data_contrato, 'assinado_em', c.assinado_em,
      'doc_hash', c.doc_hash, 'situacao', c.situacao)
    from public.ct_casais c where c.codigo = upper(btrim(p_codigo)) and c.situacao in ('assinado','cancelado')),
    jsonb_build_object('valido', false));
$$;

-- ---------------------------------------------------------------- funções do painel
create or replace function public.ct_admin_reabrir(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.ct_is_admin() then raise exception 'SEM_PERMISSAO'; end if;
  delete from public.ct_assinaturas where casal_id = p_id;
  update public.ct_casais set situacao = 'preenchendo', doc_hash = null, congelado_em = null,
    codigo = null, data_contrato = null, assinado_em = null, atualizado_em = now() where id = p_id;
  insert into public.ct_historico (casal_id, acao, detalhe, quem) values (p_id, 'Contrato reaberto pelo painel', p_motivo, auth.jwt() ->> 'email');
end $$;

create or replace function public.ct_admin_novo_link(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.ct_is_admin() then raise exception 'SEM_PERMISSAO'; end if;
  update public.ct_casais set token = encode(extensions.gen_random_bytes(18), 'hex'), atualizado_em = now() where id = p_id returning token into t;
  insert into public.ct_historico (casal_id, acao, quem) values (p_id, 'Link trocado (o anterior deixou de funcionar)', auth.jwt() ->> 'email');
  return t;
end $$;

create or replace function public.ct_admin_log(p_id uuid, p_acao text, p_detalhe text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.ct_is_admin() then raise exception 'SEM_PERMISSAO'; end if;
  insert into public.ct_historico (casal_id, acao, detalhe, quem) values (p_id, p_acao, p_detalhe, auth.jwt() ->> 'email');
end $$;

-- permissões das funções
do $$ declare f text; begin
  foreach f in array array['ct_abrir(text)','ct_salvar(text,jsonb,jsonb,integer)','ct_concluir(text)',
                           'ct_corrigir(text)','ct_assinar(text,text,text,text,text)','ct_verificar(text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array['ct_admin_reabrir(uuid,text)','ct_admin_novo_link(uuid)','ct_admin_log(uuid,text,text)','ct_is_admin()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['ct_ip()','ct_ua()','ct_so_digitos(text)','ct_cpf_valido(text)','ct_hoje()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['ct__json(public.ct_casais)','ct_pendencias(jsonb,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

grant select, insert, update, delete on public.ct_casais to authenticated;
grant select, update on public.ct_config to authenticated;
grant select on public.ct_assinaturas, public.ct_historico, public.ct_admins to authenticated;

-- Dados da organizadora usados no texto do contrato (preenchidos direto no banco, fora do repositório):
alter table public.ct_config add column if not exists org_cpf text, add column if not exists pag_conta text,
  add column if not exists pag_pix text, add column if not exists org_contatos text;
-- ct__json também devolve org_cpf, pag_conta, pag_pix e org_contatos dentro de "config".
