(function () {
  const { $, $$ } = U, C = Contrato;
  const app = $("#app");
  let cfg = null, casais = [], assin = [], hist = [], aba = "casais", filtro = "", fSit = "";
  const SIT = { nao_iniciado: "Link não aberto", preenchendo: "Preenchendo", aguardando_assinatura: "Aguardando assinatura", assinado: "Assinado", cancelado: "Cancelado" };
  const link = (c) => `${location.origin}/contratos/c/${c.token}`;

  // ------------------------------------------------------------ login
  async function iniciar() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return telaLogin();
    $("#quem").textContent = "· " + session.user.email;
    const { data: ok } = await sb.rpc("ct_is_admin");
    if (!ok) { app.innerHTML = `<div class="card centro"><h2>Sem acesso</h2><p class="sub">O e-mail ${C.esc(session.user.email)} não tem acesso ao painel de contratos.</p><button class="btn sec" id="sair">Sair</button></div>`; $("#sair").onclick = sair; return; }
    await carregar(); render();
  }
  function telaLogin() {
    app.innerHTML = `<div class="card" style="max-width:460px;margin:40px auto"><h2>Entrar no painel</h2><p class="sub">Digite seu e-mail. Você vai receber um link de acesso, como na agenda.</p>
      <input class="inp" id="email" type="email" placeholder="seu@email.com"><div class="acoes"><span></span><button class="btn pri" id="enviar">Enviar link</button></div><div id="msg"></div></div>`;
    $("#enviar").onclick = async () => {
      const email = $("#email").value.trim(); if (!U.emailValido(email)) return U.toast("Digite um e-mail válido");
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + "/contratos/admin/", shouldCreateUser: false } });
      $("#msg").innerHTML = error ? `<div class="alerta erro">${C.esc(error.message)}</div>` : `<div class="alerta ok">Link enviado para ${C.esc(email)}. Abra o e-mail neste aparelho e clique no link.</div>`;
    };
  }
  async function sair() { await sb.auth.signOut(); location.reload(); }

  async function carregar() {
    const [a, b, c, d] = await Promise.all([
      sb.from("ct_config").select("*").eq("id", 1).single(),
      sb.from("ct_casais").select("*").order("nome"),
      sb.from("ct_assinaturas").select("*"),
      sb.from("ct_historico").select("*").order("em", { ascending: false }).limit(300),
    ]);
    if (a.error || b.error) { U.toast(U.erroMsg(a.error || b.error), 5000); return; }
    cfg = a.data; casais = b.data; assin = c.data || []; hist = d.data || [];
  }

  // ------------------------------------------------------------ render
  function render() {
    app.innerHTML = `${!cfg.org_assinatura ? `<div class="alerta erro"><b>Os contratos ainda não estão liberados.</b> Faça a sua assinatura na aba "Minha assinatura". Só depois disso os casais conseguem concluir o contrato.</div>` : ""}
      ${kpis()}
      <div class="tabs">${[["casais", "Casais"], ["assinatura", "Minha assinatura"], ["testemunhas", "Testemunhas"], ["historico", "Histórico"]].map(([k, t]) => `<button class="tab ${aba === k ? "on" : ""}" data-aba="${k}">${t}</button>`).join("")}
      <span style="flex:1"></span><button class="btn sec peq" id="atualizar">↻ Atualizar</button><button class="btn sec peq" id="sair">Sair</button></div>
      <div id="corpo"></div>`;
    $$("[data-aba]").forEach((b) => (b.onclick = () => { aba = b.dataset.aba; render(); }));
    $("#atualizar").onclick = async () => { await carregar(); render(); U.toast("Atualizado"); };
    $("#sair").onclick = sair;
    ({ casais: abaCasais, assinatura: abaAssinatura, testemunhas: abaTestemunhas, historico: abaHistorico })[aba]();
  }

  function kpis() {
    const ativos = casais.filter((c) => c.situacao !== "cancelado");
    const n = (s) => casais.filter((c) => c.situacao === s).length;
    const assinados = n("assinado"), meta = cfg.meta, vagasAbertas = Math.max(0, meta - ativos.length);
    const pct = (x) => (x / meta) * 100;
    const emAndamento = n("preenchendo") + n("aguardando_assinatura");
    return `<div class="kpis">
      <div class="kpi verde"><div class="l">Contratos assinados</div><div class="v">${assinados}</div></div>
      <div class="kpi"><div class="l">Faltam para a meta (${meta})</div><div class="v">${Math.max(0, meta - assinados)}</div></div>
      <div class="kpi"><div class="l">Casais cadastrados</div><div class="v">${ativos.length}</div></div>
      <div class="kpi"><div class="l">Vagas em aberto</div><div class="v">${vagasAbertas}</div></div>
      <div class="kpi"><div class="l">Em preenchimento</div><div class="v">${emAndamento}</div></div>
      <div class="kpi"><div class="l">Link não aberto</div><div class="v">${n("nao_iniciado")}</div></div>
    </div>
    <div class="card" style="padding:16px 20px"><div style="display:flex;justify-content:space-between;font-size:14px"><b style="color:var(--verde)">${cfg.vagas} vagas · ${cfg.cortesias} cortesias · meta de ${meta} casais pagantes</b><span class="dica">${n("cancelado")} cancelado(s)</span></div>
      <div class="barra"><div style="width:${pct(assinados)}%;background:var(--verde)"></div><div style="width:${pct(n("aguardando_assinatura"))}%;background:#4C7BB8"></div><div style="width:${pct(n("preenchendo"))}%;background:var(--ouro)"></div><div style="width:${pct(n("nao_iniciado"))}%;background:#C9C2B2"></div></div>
      <div class="leg"><span><i style="background:var(--verde)"></i>Assinados ${assinados}</span><span><i style="background:#4C7BB8"></i>Aguardando assinatura ${n("aguardando_assinatura")}</span><span><i style="background:var(--ouro)"></i>Preenchendo ${n("preenchendo")}</span><span><i style="background:#C9C2B2"></i>Link não aberto ${n("nao_iniciado")}</span><span><i style="background:var(--linha)"></i>Vagas em aberto ${vagasAbertas}</span></div></div>`;
  }

  // ------------------------------------------------------------ casais
  function abaCasais() {
    const lista = emOrdem(casais).filter((c) => (!fSit || c.situacao === fSit) && (!filtro || norm(c.nome + " " + (c.convidado_por || "") + " " + (c.dados?.esposo?.nome || "") + " " + (c.dados?.esposa?.nome || "")).includes(norm(filtro))));
    $("#corpo").innerHTML = `<div class="tools">
        <input class="inp" id="busca" placeholder="Buscar casal ou quem convidou" style="max-width:240px;padding:9px 12px" value="${C.esc(filtro)}">
        <select class="inp" id="fsit" style="max-width:190px;padding:9px 12px"><option value="">Todas as situações</option>${Object.entries(SIT).map(([k, t]) => `<option value="${k}" ${fSit === k ? "selected" : ""}>${t}</option>`).join("")}</select>
        <span style="flex:1;min-width:8px"></span>
        <button class="btn pri peq" id="novo">+ Novo casal</button>
        <button class="btn sec peq" id="csv">⬇ Planilha Excel</button>
        <button class="btn sec peq" id="hotel">📄 Lista para o hotel</button>
        <button class="btn sec peq" id="hotel2">📄 Lista para compras</button>
      </div>
      <div class="card" style="padding:0;overflow:auto"><table class="lista"><tr><th>#</th><th>Casal</th><th>Convidado por</th><th>Situação</th><th>Pagamento</th><th>Atualizado</th><th>Ações</th></tr>
      ${lista.map((c) => `<tr>
        <td>${c.numero}</td>
        <td><b>${C.esc(c.dados?.esposo?.nome && c.dados?.esposa?.nome ? c.dados.esposo.nome.split(" ")[0] + " e " + c.dados.esposa.nome.split(" ")[0] : c.nome)}</b>${c.foi_2026 === false ? ' <span class="badge" style="background:var(--verde);color:#fff">novo</span>' : ""}${c.obs ? `<div class="dica">${C.esc(c.obs)}</div>` : ""}${c.dados?.esposo?.nome ? `<div class="dica">${C.esc(c.nome)}</div>` : ""}</td>
        <td>${C.esc(c.dados?.casal?.convidado_por || c.convidado_por || "")}</td>
        <td><span class="badge s-${c.situacao}">${SIT[c.situacao]}</span>${c.situacao === "aguardando_assinatura" ? `<div class="dica">${assin.filter((a) => a.casal_id === c.id).map((a) => a.papel).join(" e ") || "nenhum"} assinou</div>` : ""}</td>
        <td class="dica">${c.pagamento?.forma ? C.esc(C.descreverPagamento(c.pagamento, cfg).resumo) : "—"}</td>
        <td class="dica">${C.esc(C.dataHora(c.atualizado_em).slice(0, 17))}</td>
        <td style="white-space:nowrap">
          <button class="btn sec peq" data-copiar="${c.id}" title="Copiar link">🔗 Link</button>
          <button class="btn sec peq" data-zap="${c.id}" title="Enviar pelo WhatsApp">WhatsApp</button>
          ${c.situacao === "assinado" ? `<button class="btn ouro peq" data-pdf="${c.id}">PDF</button>` : ""}
          <button class="btn sec peq" data-mais="${c.id}">⋯</button>
        </td></tr>`).join("")}
      </table>${!lista.length ? `<p class="centro dica" style="padding:20px">Nenhum casal encontrado.</p>` : ""}</div>`;
    $("#busca").oninput = (e) => { filtro = e.target.value; const pos = e.target.selectionStart; abaCasais(); const b = $("#busca"); b.focus(); b.setSelectionRange(pos, pos); };
    $("#fsit").onchange = (e) => { fSit = e.target.value; abaCasais(); };
    $("#novo").onclick = () => editar(null);
    $("#csv").onclick = exportarCSV;
    $("#hotel").onclick = () => listaHotel(false);
    $("#hotel2").onclick = () => listaHotel(true);
    $$("[data-copiar]").forEach((b) => (b.onclick = async () => { const c = porId(b.dataset.copiar); await navigator.clipboard.writeText(link(c)); U.toast("Link copiado: " + c.nome); }));
    $$("[data-zap]").forEach((b) => (b.onclick = () => zap(porId(b.dataset.zap))));
    $$("[data-pdf]").forEach((b) => (b.onclick = () => pdfCasal(porId(b.dataset.pdf), b)));
    $$("[data-mais]").forEach((b) => (b.onclick = () => mais(porId(b.dataset.mais))));
  }
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const porId = (id) => casais.find((c) => c.id === id);

  function zap(c) {
    const primeiro = c.nome.split(/ e | /)[0];
    const msg = `Olá, ${primeiro}! A paz do Senhor.\n\nSegue o link do contrato de vocês para o *9º Encontro de Casais 2027* (03 a 05/12, em Pirenópolis-GO):\n\n${link(c)}\n\nÉ só abrir, preencher os dados do casal, escolher a forma de pagamento e assinar pelo celular (cada um assina com o dedo na tela). No fim, vocês baixam o contrato em PDF.\n\nEsse link é só de vocês, não repassem. Dúvidas, estamos à disposição.\n\nMinistério Seara Viva`;
    const tel = U.digitos(c.dados?.esposo?.celular || c.dados?.esposa?.celular || "");
    window.open(`https://wa.me/${tel ? "55" + tel : ""}?text=${encodeURIComponent(msg)}`, "_blank");
    sb.rpc("ct_admin_log", { p_id: c.id, p_acao: "Link enviado pelo WhatsApp", p_detalhe: null });
  }

  function modal(html, onok) {
    const bg = document.createElement("div"); bg.className = "modal-bg"; bg.innerHTML = `<div class="modal">${html}</div>`;
    document.body.appendChild(bg); bg.addEventListener("click", (e) => { if (e.target === bg) bg.remove(); });
    bg.querySelectorAll("[data-fechar]").forEach((b) => (b.onclick = () => bg.remove()));
    if (onok) bg.querySelector("[data-ok]").onclick = () => onok(bg);
    return bg;
  }

  function editar(c) {
    modal(`<h2>${c ? "Editar casal" : "Novo casal"}</h2>
      <label class="f">Nome do casal (como aparece na lista)</label><input class="inp" id="m_nome" value="${C.esc(c?.nome || "")}" placeholder="Ex.: João e Maria">
      <label class="f" style="margin-top:10px">Convidado por</label><input class="inp" id="m_conv" value="${C.esc(c?.convidado_por || "")}">
      <label class="f" style="margin-top:10px">Participou em 2026?</label><select class="inp" id="m_2026"><option value="true" ${c?.foi_2026 !== false ? "selected" : ""}>Sim</option><option value="false" ${c?.foi_2026 === false ? "selected" : ""}>Não (novo)</option></select>
      <label class="f" style="margin-top:10px">Observação (só o painel vê)</label><input class="inp" id="m_obs" value="${C.esc(c?.obs || "")}">
      <div class="acoes"><button class="btn sec" data-fechar>Cancelar</button><button class="btn pri" data-ok>Salvar</button></div>`, async (bg) => {
      const reg = { nome: $("#m_nome", bg).value.trim(), convidado_por: $("#m_conv", bg).value.trim() || null, foi_2026: $("#m_2026", bg).value === "true", obs: $("#m_obs", bg).value.trim() || null, atualizado_em: new Date().toISOString() };
      if (!reg.nome) return U.toast("Digite o nome do casal");
      const r = c ? await sb.from("ct_casais").update(reg).eq("id", c.id) : await sb.from("ct_casais").insert(reg);
      if (r.error) return U.toast(U.erroMsg(r.error), 4000);
      bg.remove(); await carregar(); render(); U.toast(c ? "Salvo" : "Casal cadastrado. Copie o link e envie.");
    });
  }

  function mais(c) {
    const h = hist.filter((x) => x.casal_id === c.id).slice(0, 12);
    const bg = modal(`<h2>${C.esc(c.nome)}</h2><p class="sub">${SIT[c.situacao]}${c.codigo ? " · código " + c.codigo : ""}</p>
      <div style="display:grid;gap:8px">
        <button class="btn sec" data-a="abrir">Abrir a página do casal</button>
        <button class="btn sec" data-a="editar">Editar nome, convidado ou observação</button>
        ${c.situacao !== "nao_iniciado" && c.situacao !== "cancelado" ? `<button class="btn sec" data-a="ficha">Ver ficha e contrato</button>` : ""}
        <button class="btn sec" data-a="novolink">Trocar o link (o antigo para de funcionar)</button>
        ${["aguardando_assinatura", "assinado"].includes(c.situacao) ? `<button class="btn perigo" data-a="reabrir">Reabrir para correção (apaga as assinaturas)</button>` : ""}
        ${c.situacao !== "cancelado" ? `<button class="btn perigo" data-a="cancelar">Cancelar inscrição (desistência)</button>` : `<button class="btn sec" data-a="reativar">Reativar inscrição</button>`}
        ${c.situacao === "nao_iniciado" ? `<button class="btn perigo" data-a="excluir">Excluir (cadastro feito por engano)</button>` : ""}
      </div>
      ${h.length ? `<h3 class="ct-h">Histórico</h3>${h.map((x) => `<div class="dica">${C.esc(C.dataHora(x.em).slice(0, 17))} · ${C.esc(x.acao)}${x.detalhe ? " · " + C.esc(x.detalhe) : ""}</div>`).join("")}` : ""}
      <div class="acoes"><span></span><button class="btn sec" data-fechar>Fechar</button></div>`);
    bg.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
      const a = b.dataset.a, reload = async (msg) => { bg.remove(); await carregar(); render(); if (msg) U.toast(msg); };
      if (a === "abrir") window.open(link(c), "_blank");
      if (a === "editar") { bg.remove(); editar(c); }
      if (a === "ficha") { bg.remove(); verContrato(c); }
      if (a === "novolink") { if (!confirm("Trocar o link deste casal? O link enviado antes deixa de funcionar.")) return; const r = await sb.rpc("ct_admin_novo_link", { p_id: c.id }); if (r.error) return U.toast(U.erroMsg(r.error)); await reload("Link trocado. Envie o novo link ao casal."); }
      if (a === "reabrir") { const m = prompt("Motivo da reabertura (fica no histórico):"); if (m === null) return; const r = await sb.rpc("ct_admin_reabrir", { p_id: c.id, p_motivo: m }); if (r.error) return U.toast(U.erroMsg(r.error)); await reload("Contrato reaberto. O casal pode corrigir e assinar de novo."); }
      if (a === "cancelar") { const m = prompt("Motivo do cancelamento (ex.: desistiu em 10/03/2027):"); if (m === null) return; const r = await sb.from("ct_casais").update({ situacao: "cancelado", cancelado_motivo: m, atualizado_em: new Date().toISOString() }).eq("id", c.id); if (r.error) return U.toast(U.erroMsg(r.error)); await sb.rpc("ct_admin_log", { p_id: c.id, p_acao: "Inscrição cancelada", p_detalhe: m }); await reload("Inscrição cancelada"); }
      if (a === "reativar") { const nova = c.codigo ? "assinado" : (Object.keys(c.dados || {}).length ? "preenchendo" : "nao_iniciado"); const r = await sb.from("ct_casais").update({ situacao: nova, cancelado_motivo: null }).eq("id", c.id); if (r.error) return U.toast(U.erroMsg(r.error)); await sb.rpc("ct_admin_log", { p_id: c.id, p_acao: "Inscrição reativada", p_detalhe: null }); await reload("Reativada"); }
      if (a === "excluir") { if (!confirm(`Excluir ${c.nome}? Use só para cadastro feito por engano.`)) return; const r = await sb.from("ct_casais").delete().eq("id", c.id); if (r.error) return U.toast(U.erroMsg(r.error)); await reload("Excluído"); }
    }));
  }

  function montarCT(c) {
    const s = {}; assin.filter((a) => a.casal_id === c.id).forEach((a) => (s[a.papel] = a));
    const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    return { ...c, hoje, assinaturas: s, config: cfg };
  }
  function verContrato(c) {
    const bg = modal(`<div class="acoes" style="margin-top:0"><h2 style="margin:0">${C.esc(c.nome)}</h2><button class="btn sec peq" data-fechar>Fechar</button></div><div class="contrato rolar" style="margin-top:10px">${C.html(montarCT(c))}</div>`);
    bg.querySelector(".modal").style.maxWidth = "900px";
  }
  async function pdfCasal(c, b) { b.disabled = true; try { await C.baixarPDF(montarCT(c)); } finally { b.disabled = false; } }

  // ------------------------------------------------------------ exportações
  function baixar(nome, conteudo) {
    const blob = new Blob(["\ufeff" + conteudo], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; a.click();
  }
  const csv = (linhas) => linhas.map((l) => l.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  function exportarCSV() {
    const cab = ["Nº", "Casal", "Situação", "Convidado por", "Novo em 2027", "Esposo", "CPF esposo", "Nasc. esposo", "Celular esposo", "E-mail esposo", "Camiseta esposo", "Calçado esposo", "Restrição esposo",
      "Esposa", "CPF esposa", "Nasc. esposa", "Celular esposa", "E-mail esposa", "Camiseta esposa", "Calçado esposa", "Restrição esposa",
      "Endereço", "Cidade", "UF", "CEP", "Casamento", "Membro", "Igreja", "Emergência", "Uso de imagem", "Pagamento", "Data do contrato", "Código", "Observação"];
    const lin = emOrdem(casais).map((c) => { const e = c.dados?.esposo || {}, a = c.dados?.esposa || {}, k = c.dados?.casal || {}; const cam = (x) => (x.camiseta === "outro" ? x.camiseta_outro : x.camiseta);
      return [c.numero, c.nome, SIT[c.situacao], k.convidado_por || c.convidado_por, c.foi_2026 === false ? "Sim" : "Não", e.nome, C.cpfFmt(e.cpf), C.dataBR(e.nascimento), e.celular, e.email, cam(e), e.calcado, e.restricao,
        a.nome, C.cpfFmt(a.cpf), C.dataBR(a.nascimento), a.celular, a.email, cam(a), a.calcado, a.restricao,
        [k.logradouro, k.numero, k.complemento, k.bairro].filter(Boolean).join(", "), k.cidade, k.uf, k.cep, C.dataBR(k.casamento), k.membro === "sim" ? "Sim" : k.membro === "nao" ? "Não" : "", k.igreja,
        [k.emerg_nome, k.emerg_parentesco, k.emerg_tel].filter(Boolean).join(" · "), k.imagem === "autoriza" ? "Autoriza" : k.imagem === "nao" ? "Não autoriza" : "",
        c.pagamento?.forma ? C.descreverPagamento(c.pagamento, cfg).resumo : "", C.dataBR(c.data_contrato), c.codigo, c.obs]; });
    baixar("Contratos 9º Encontro de Casais 2027.csv", csv([cab, ...lin]));
  }
  // Nome usado para ordenar: o do esposo, quando já preenchido; senão o nome da lista
  const nomeOrdem = (c) => norm((c.dados && c.dados.esposo && c.dados.esposo.nome) || c.nome);
  const emOrdem = (lista) => lista.slice().sort((a, b) => nomeOrdem(a).localeCompare(nomeOrdem(b), "pt-BR"));

  // Listas em PDF (só contratos assinados, sempre em ordem alfabética)
  function listaHotel(completa) {
    const ass = emOrdem(casais.filter((c) => c.situacao === "assinado"));
    if (!ass.length) return U.toast("Ainda não há contratos assinados");
    const titulo = completa ? "Lista de Encontristas para compras" : "Lista para o hotel";
    const bg = modal(`<h2>${titulo}</h2><p class="sub">${ass.length} casais com contrato assinado, em ordem alfabética.</p>
      <div style="display:grid;gap:10px"><button class="btn pri" data-modo="ver">👁 Visualizar (abre em outra aba)</button><button class="btn sec" data-modo="baixar">⬇ Baixar PDF</button></div>
      <div class="acoes"><span></span><button class="btn sec" data-fechar>Fechar</button></div>`);
    bg.querySelectorAll("[data-modo]").forEach((b) => (b.onclick = async () => {
      const ver = b.dataset.modo === "ver";
      const janela = ver ? window.open("", "_blank") : null; // abre já no clique para o navegador não bloquear
      if (janela) janela.document.write('<p style="font-family:sans-serif;padding:20px">Gerando PDF…</p>');
      b.disabled = true;
      try {
        const doc = await montarLista(completa, ass);
        const pdf = pdfMake.createPdf(doc);
        if (ver && janela) { const blob = await new Promise((res) => pdf.getBlob(res)); janela.location.href = URL.createObjectURL(blob); } else pdf.download(`${titulo} - 9º Encontro de Casais 2027.pdf`);
        bg.remove();
      } catch (e) { if (janela) janela.close(); U.toast(U.erroMsg(e), 4000); b.disabled = false; }
    }));
  }

  async function montarLista(completa, ass) {
    {
      const r = await fetch("/contratos/assets/logo-verde.png"), blob = await r.blob();
      const logo = await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(blob); });
      const G = "#233021", SAND = "#F6F0E2", GREY = "#6B6455";
      const cam = (x) => (x.camiseta === "outro" ? x.camiseta_outro || "outro" : x.camiseta || "");
      const rg = (x) => [x.rg, x.rg_orgao].filter(Boolean).join(" ");
      const endereco = (k) => [[k.logradouro, k.numero, k.complemento].filter(Boolean).join(", "), k.bairro, [k.cidade, k.uf].filter(Boolean).join("/"), k.cep ? "CEP " + k.cep : ""].filter(Boolean).join(" · ");
      const th = (t) => ({ text: t, bold: true, color: "#fff", fillColor: G, fontSize: 8.5, alignment: "center" });
      const td = (t, o = {}) => ({ text: t || "", fontSize: 8.5, ...o });
      const meio = { alignment: "center", margin: [0, 7, 0, 0] }; // centraliza nas duas linhas do casal
      let head, widths, body;
      if (!completa) {
        head = ["Esposo", "CPF", "RG", "Esposa", "CPF", "RG", "Endereço", "Tel. esposo"].map(th);
        widths = ["*", 66, 74, "*", 66, 74, 170, 68];
        body = [head, ...ass.map((c, k) => {
          const e = c.dados.esposo || {}, a = c.dados.esposa || {}, fill = k % 2 ? SAND : null;
          return [td(e.nome), td(C.cpfFmt(e.cpf), { alignment: "center" }), td(rg(e), { alignment: "center" }), td(a.nome), td(C.cpfFmt(a.cpf), { alignment: "center" }), td(rg(a), { alignment: "center" }), td(endereco(c.dados.casal || {})), td(e.celular, { alignment: "center" })].map((x) => ({ ...x, fillColor: fill }));
        })];
      } else {
        head = ["Nº", "Quarto", "Nome completo", "CPF", "Nascimento", "Camiseta", "Calçado", "Data de casamento", "Restrição alimentar / saúde"].map(th);
        widths = [24, 52, "*", 76, 60, 58, 44, 66, 150];
        body = [head];
        ass.forEach((c, k) => {
          const fill = k % 2 ? SAND : null;
          ["esposo", "esposa"].forEach((p, i) => {
            const x = c.dados[p] || {};
            body.push([
              i === 0 ? td(String(k + 1), { rowSpan: 2, bold: true, fillColor: fill, ...meio }) : {},
              i === 0 ? td("", { rowSpan: 2, fillColor: fill }) : {},
              td(x.nome, { fillColor: fill }), td(C.cpfFmt(x.cpf), { alignment: "center", fillColor: fill }), td(C.dataBR(x.nascimento), { alignment: "center", fillColor: fill }),
              td(cam(x), { alignment: "center", fillColor: fill }), td(x.calcado, { alignment: "center", fillColor: fill }),
              i === 0 ? td(C.dataBR(c.dados.casal && c.dados.casal.casamento), { rowSpan: 2, fillColor: fill, ...meio }) : {},
              td(x.restricao, { fillColor: fill }),
            ]);
          });
        });
      }
      const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
      const titulo = completa ? "Lista de Encontristas para compras" : "Lista para o hotel";
      const doc = {
        pageSize: "A4", pageOrientation: "landscape", pageMargins: [30, 70, 30, 44],
        defaultStyle: { font: "Roboto", fontSize: 9, color: "#26302A" },
        info: { title: titulo + " - 9º Encontro de Casais 2027", author: "Ministério Seara Viva" },
        header: () => ({ margin: [30, 20, 30, 0], columns: [{ image: logo, width: 110 }, { stack: [
          { text: titulo.toUpperCase(), bold: true, color: G, fontSize: 11, alignment: "right" },
          { text: "9º Encontro de Casais 2027 · 03 a 05/12/2027 · Quinta Santa Bárbara Eco Resort, Pirenópolis-GO", fontSize: 7.5, color: GREY, alignment: "right" }] }] }),
        footer: (cur, tot) => ({ margin: [30, 12, 30, 0], columns: [{ text: `Gerada em ${hoje} · ${ass.length} casais · ${ass.length * 2} pessoas · em ordem alfabética · contém dados pessoais (LGPD): uso restrito à organização${completa ? "" : " e ao hotel"}`, fontSize: 7, color: GREY }, { text: `Página ${cur} de ${tot}`, alignment: "right", fontSize: 7, color: GREY }] }),
        content: [{ table: { headerRows: 1, dontBreakRows: true, widths, body },
          layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => "#D9CBB0", vLineColor: () => "#D9CBB0", paddingTop: () => 4, paddingBottom: () => 4 } }],
      };
      return doc;
    }
  }

  // ------------------------------------------------------------ assinatura do pastor
  function abaAssinatura() {
    $("#corpo").innerHTML = `<div class="card"><h2>Assinatura da organizadora</h2>
      <p class="sub">Esta assinatura vai em <b>todos</b> os contratos, como ${C.esc(cfg.org_nome)} · ${C.esc(cfg.org_cargo)}. Enquanto ela não for feita, os casais conseguem preencher, mas não conseguem concluir.</p>
      ${cfg.org_assinatura ? `<div class="alerta ok">Assinado em ${C.esc(C.dataHora(cfg.org_assinado_em))} por ${C.esc(cfg.org_assinado_por || "")}.</div><div class="centro"><img src="${cfg.org_assinatura}" style="max-height:90px"></div><p class="dica">Se quiser trocar, assine de novo abaixo. Os contratos já assinados pelos casais ficam com a assinatura nova também.</p>` : ""}
      <div class="pad-box" id="pad_org"><canvas></canvas><div class="base"></div><div class="ph">assine aqui</div></div>
      <label class="check"><input type="checkbox" id="ck_org"> Assino, em nome do Ministério Seara Viva, os contratos do 9º Encontro de Casais 2027 na versão ${C.esc(cfg.contrato_versao)}.</label>
      <div class="acoes"><button class="btn sec" id="limpar">Limpar</button><button class="btn ouro" id="salvar">Salvar minha assinatura</button></div></div>`;
    const pad = PadAssinatura($("#pad_org"));
    $("#limpar").onclick = () => pad.limpar();
    $("#salvar").onclick = async () => {
      if (pad.vazio()) return U.toast("Faça a assinatura no quadro");
      if (!$("#ck_org").checked) return U.toast("Marque a confirmação");
      const { data: { session } } = await sb.auth.getSession();
      const r = await sb.from("ct_config").update({ org_assinatura: pad.png(), org_assinado_em: new Date().toISOString(), org_assinado_por: session.user.email, atualizado_em: new Date().toISOString() }).eq("id", 1);
      if (r.error) return U.toast(U.erroMsg(r.error), 4000);
      await sb.rpc("ct_admin_log", { p_id: null, p_acao: "Assinatura da organizadora salva", p_detalhe: session.user.email });
      await carregar(); render(); U.toast("Assinatura salva. Os contratos estão liberados.");
    };
  }

  function abaTestemunhas() {
    const bloco = (k, n) => `<div class="card"><h2>Testemunha ${n}</h2>
      ${cfg[k + "_casal"] ? `<div class="alerta info">Vinculada ao contrato de ${C.esc(porId(cfg[k + "_casal"])?.nome || "um casal")} (${cfg[k + "_papel"]}). A assinatura vem desse contrato e se atualiza sozinha se ele for assinado de novo.</div>` : ""}
      ${cfg[k + "_assinatura"] ? `<div class="alerta ok">Assinou em ${C.esc(C.dataHora(cfg[k + "_assinado_em"]))}.</div><img src="${cfg[k + "_assinatura"]}" style="max-height:70px">` : ""}
      <div class="ct-box" style="margin-bottom:12px"><b>Usar a assinatura de quem já assinou o próprio contrato</b>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><select class="inp" id="${k}_usar" style="max-width:420px"><option value="">Escolha a pessoa…</option>${assin.map((a) => `<option value="${a.id}">${C.esc(a.nome)} (${a.papel})</option>`).join("")}</select>
        <button class="btn ouro peq" id="usar_${k}">Usar esta assinatura</button></div></div>
      <div class="grid"><div><label class="f">Nome completo</label><input class="inp" id="${k}_nome" value="${C.esc(cfg[k + "_nome"] || "")}"></div><div><label class="f">CPF</label><input class="inp" id="${k}_cpf" value="${C.esc(C.cpfFmt(cfg[k + "_cpf"] || ""))}"></div></div>
      <p class="dica">A testemunha assina abaixo, neste aparelho. A assinatura entra em todos os contratos.</p>
      <div class="pad-box" id="pad_${k}"><canvas></canvas><div class="base"></div><div class="ph">assinatura da testemunha ${n}</div></div>
      <div class="acoes"><button class="btn perigo peq" id="rem_${k}">Remover testemunha</button><span><button class="btn sec" id="lim_${k}">Limpar</button> <button class="btn pri" id="sal_${k}">Salvar testemunha ${n}</button></span></div></div>`;
    $("#corpo").innerHTML = `<div class="alerta info">Opcional. O contrato (Cláusula 12.4) diz que, assinado por duas testemunhas, vale como título executivo, o que facilita uma cobrança na Justiça. As testemunhas precisam ser maiores de idade e não podem ser o pastor que assina pela organização nem parentes próximos dele.</div>${bloco("t1", 1)}${bloco("t2", 2)}`;
    ["t1", "t2"].forEach((k) => {
      const pad = PadAssinatura($(`#pad_${k}`));
      $(`#${k}_cpf`).oninput = (e) => (e.target.value = U.mascaraCPF(e.target.value));
      $(`#lim_${k}`).onclick = () => pad.limpar();
      $(`#sal_${k}`).onclick = async () => {
        const nome = $(`#${k}_nome`).value.trim(), cpf = U.digitos($(`#${k}_cpf`).value);
        if (nome.split(/\s+/).length < 2) return U.toast("Digite o nome completo");
        if (!U.cpfValido(cpf)) return U.toast("CPF inválido");
        const upd = { [k + "_nome"]: nome, [k + "_cpf"]: cpf, atualizado_em: new Date().toISOString() };
        if (!pad.vazio()) { upd[k + "_assinatura"] = pad.png(); upd[k + "_assinado_em"] = new Date().toISOString(); }
        else if (!cfg[k + "_assinatura"]) return U.toast("Falta a assinatura da testemunha");
        const r = await sb.from("ct_config").update(upd).eq("id", 1); if (r.error) return U.toast(U.erroMsg(r.error));
        await carregar(); render(); U.toast("Testemunha salva");
      };
      $(`#usar_${k}`).onclick = async () => {
        const a = assin.find((x) => String(x.id) === $(`#${k}_usar`).value);
        if (!a) return U.toast("Escolha a pessoa");
        if (!confirm(`Usar a assinatura de ${a.nome.trim()} como testemunha ${k.slice(1)} em todos os contratos?`)) return;
        const r = await sb.from("ct_config").update({ [k + "_nome"]: a.nome.trim(), [k + "_cpf"]: a.cpf, [k + "_assinatura"]: a.imagem, [k + "_assinado_em"]: a.assinado_em, atualizado_em: new Date().toISOString() }).eq("id", 1);
        if (r.error) return U.toast(U.erroMsg(r.error));
        await sb.rpc("ct_admin_log", { p_id: a.casal_id, p_acao: `Testemunha ${k.slice(1)} definida`, p_detalhe: a.nome.trim() });
        await carregar(); render(); U.toast("Testemunha salva");
      };
      $(`#rem_${k}`).onclick = async () => {
        if (!confirm("Remover esta testemunha de todos os contratos?")) return;
        const r = await sb.from("ct_config").update({ [k + "_nome"]: null, [k + "_cpf"]: null, [k + "_assinatura"]: null, [k + "_assinado_em"]: null }).eq("id", 1);
        if (r.error) return U.toast(U.erroMsg(r.error)); await carregar(); render();
      };
    });
  }

  function abaHistorico() {
    const nome = (id) => porId(id)?.nome || (id ? "(excluído)" : "Geral");
    $("#corpo").innerHTML = `<div class="card" style="padding:0;overflow:auto"><table class="lista"><tr><th>Quando</th><th>Casal</th><th>O que aconteceu</th><th>Quem / IP</th></tr>
      ${hist.map((h) => `<tr><td class="dica">${C.esc(C.dataHora(h.em).slice(0, 17))}</td><td>${C.esc(nome(h.casal_id))}</td><td>${C.esc(h.acao)}${h.detalhe ? " · " + C.esc(h.detalhe) : ""}</td><td class="dica">${C.esc(h.quem || h.ip || "")}</td></tr>`).join("")}</table></div>`;
  }

  iniciar();
})();
