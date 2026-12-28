(function () {
  const { $, $$ } = U, C = Contrato;
  const app = $("#app");
  const token = (location.pathname.split("/c/")[1] || "").replace(/\/.*/, "") || new URLSearchParams(location.search).get("t") || "";
  let ct = null, dados = {}, pag = {}, passo = 0, salvando = false;

  const PASSOS = ["Início", "Esposo", "Esposa", "Casal", "Pagamento", "Contrato", "Assinaturas"];
  const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
  const TAM = ["PP", "P", "M", "G", "GG", "XG", "outro"];

  // ------------------------------------------------------------ início
  async function iniciar() {
    if (!token) return erroTela("Link incompleto", "Abra o link exatamente como recebeu da organização.");
    try {
      const { data, error } = await sb.rpc("ct_abrir", { p_token: token });
      if (error) throw error;
      carregar(data);
    } catch (e) { erroTela("Não foi possível abrir o contrato", U.erroMsg(e)); }
  }
  function carregar(data) {
    ct = data; dados = JSON.parse(JSON.stringify(ct.dados || {})); pag = JSON.parse(JSON.stringify(ct.pagamento || {}));
    dados.esposo = dados.esposo || {}; dados.esposa = dados.esposa || {}; dados.casal = dados.casal || {};
    if (!dados.casal.convidado_por && ct.convidado_por) dados.casal.convidado_por = ct.convidado_por;
    if (!ct.config.org_assinatura) return erroTela("Contrato em preparação", "A organização ainda está liberando os contratos. Tente de novo em breve.");
    if (ct.situacao === "assinado") return telaConcluido();
    if (ct.situacao === "aguardando_assinatura") return telaAssinaturas();
    passo = Math.min(ct.etapa || 0, 5);
    render();
  }
  function erroTela(t, m) {
    app.innerHTML = `<div class="card centro"><h2>${C.esc(t)}</h2><p class="sub">${C.esc(m)}</p><p>Dúvidas: fale com a organização do encontro.</p></div>`;
  }

  // ------------------------------------------------------------ campos
  const campo = (grupo, k, rotulo, tipo = "text", o = {}) => {
    const v = (dados[grupo] || {})[k] ?? "";
    const id = `${grupo}__${k}`;
    let inp;
    if (tipo === "select") inp = `<select class="inp" id="${id}" data-g="${grupo}" data-k="${k}"><option value="">Selecione…</option>${o.opcoes.map((x) => `<option ${String(v) === String(x) ? "selected" : ""}>${x}</option>`).join("")}</select>`;
    else if (tipo === "radio") inp = `<div class="opcoes">${o.opcoes.map(([val, txt]) => `<label class="opcao ${v === val ? "sel" : ""}"><input type="radio" name="${id}" value="${val}" data-g="${grupo}" data-k="${k}" ${v === val ? "checked" : ""}>${txt}</label>`).join("")}</div>`;
    else inp = `<input class="inp" id="${id}" type="${tipo}" data-g="${grupo}" data-k="${k}" value="${C.esc(v)}" ${o.ph ? `placeholder="${o.ph}"` : ""} ${o.mask ? `data-mask="${o.mask}"` : ""} ${o.max ? `max="${o.max}"` : ""} ${o.min ? `min="${o.min}"` : ""} ${o.inputmode ? `inputmode="${o.inputmode}"` : ""} autocomplete="off">`;
    return `<div class="campo ${o.full ? "full" : ""}" data-campo="${id}"><label class="f" for="${id}">${rotulo}${o.opcional ? "" : ' <span class="req">*</span>'}</label>${inp}${o.dica ? `<div class="dica">${o.dica}</div>` : ""}<div class="msg"></div></div>`;
  };

  function formPessoa(g, titulo) {
    const x = dados[g];
    return `<div class="card"><h2>${titulo}</h2><p class="sub">Preencha como está nos documentos. Os campos com <span style="color:var(--ouro2)">*</span> são obrigatórios.</p>
      <div class="grid">
        ${campo(g, "nome", "Nome completo", "text", { full: true })}
        ${campo(g, "cpf", "CPF", "text", { mask: "cpf", inputmode: "numeric", ph: "000.000.000-00" })}
        ${campo(g, "nascimento", "Data de nascimento", "date", { max: ct.hoje })}
        ${campo(g, "rg", "RG", "text")}
        ${campo(g, "rg_orgao", "Órgão emissor do RG", "text", { ph: "Ex.: SSP-DF" })}
        ${campo(g, "celular", "Celular (WhatsApp)", "tel", { mask: "tel", inputmode: "numeric", ph: "(61) 99999-9999" })}
        ${campo(g, "email", "E-mail", "email", { ph: "nome@email.com" })}
        ${campo(g, "camiseta", "Tamanho da camiseta", "select", { opcoes: TAM })}
        <div class="campo ${x.camiseta === "outro" ? "" : "oculto"}" data-campo="${g}__camiseta_outro" id="box_${g}_outro"><label class="f">Qual tamanho? <span class="req">*</span></label><input class="inp" data-g="${g}" data-k="camiseta_outro" value="${C.esc(x.camiseta_outro || "")}"><div class="msg"></div></div>
        ${campo(g, "calcado", "Tamanho do calçado", "text", { inputmode: "numeric", ph: "Ex.: 40" })}
        <div class="campo full" data-campo="${g}__restricao"><label class="f">Restrição alimentar ou de saúde <span class="req">*</span></label>
          <input class="inp" data-g="${g}" data-k="restricao" value="${C.esc(x.restricao || "")}" placeholder="Ex.: intolerância à lactose, diabetes, alergia a camarão…">
          <label class="check" style="margin-top:8px"><input type="checkbox" data-nenhuma="${g}" ${x.restricao === "Nenhuma" ? "checked" : ""}> Não tenho nenhuma restrição</label><div class="msg"></div></div>
      </div></div>`;
  }

  function formCasal() {
    const c = dados.casal;
    return `<div class="card"><h2>Dados do casal</h2><p class="sub">Digite o CEP e o endereço é preenchido sozinho.</p>
      <div class="grid">
        ${campo("casal", "cep", "CEP", "text", { mask: "cep", inputmode: "numeric", ph: "00000-000" })}
        ${campo("casal", "numero", "Número", "text")}
        ${campo("casal", "logradouro", "Endereço (rua, quadra, conjunto)", "text", { full: true })}
        ${campo("casal", "complemento", "Complemento", "text", { opcional: true, ph: "Apto, bloco… (opcional)" })}
        ${campo("casal", "bairro", "Bairro", "text")}
        ${campo("casal", "cidade", "Cidade", "text")}
        ${campo("casal", "uf", "UF", "select", { opcoes: UFS })}
        ${campo("casal", "casamento", "Data de casamento", "date", { max: ct.hoje })}
        ${campo("casal", "membro", "São membros da Seara Viva?", "radio", { opcoes: [["sim", "Sim"], ["nao", "Não"]] })}
        <div class="campo full ${c.membro === "nao" ? "" : "oculto"}" data-campo="casal__igreja" id="box_igreja"><label class="f">Igreja que frequentam <span class="req">*</span></label><input class="inp" data-g="casal" data-k="igreja" value="${C.esc(c.igreja || "")}" placeholder="Nome da igreja (ou 'Nenhuma')"><div class="msg"></div></div>
        ${campo("casal", "convidado_por", "Convidados por", "text", { full: true, dica: "Quem convidou vocês para o encontro. Se ninguém, escreva \"Ninguém\"." })}
        ${campo("casal", "emerg_nome", "Contato de emergência: nome", "text")}
        ${campo("casal", "emerg_parentesco", "Parentesco", "text", { ph: "Ex.: irmã, filho" })}
        ${campo("casal", "emerg_tel", "Telefone de emergência", "tel", { mask: "tel", inputmode: "numeric" })}
        ${campo("casal", "imagem", "Uso de imagem (Cláusula 10.2)", "radio", { full: true, opcoes: [["autoriza", "Autorizamos"], ["nao", "Não autorizamos"]], dica: "Fotos e vídeos do encontro nas redes do Ministério, sem fins comerciais." })}
      </div></div>`;
  }

  // ------------------------------------------------------------ pagamento
  const hojeYM = () => ct.hoje.slice(0, 7);
  function mesesDisponiveis() {
    const inicio = hojeYM() > "2027-01" ? hojeYM() : "2027-01", out = [];
    for (let m = inicio; m <= "2027-11"; m = C.addMes(m, 1)) out.push(m);
    return out;
  }
  function formPagamento() {
    const cfg = ct.config, pode11 = ct.hoje <= cfg.limite_11x, meses = mesesDisponiveis();
    const maxParc = pag.mes_inicio ? meses.filter((m) => m >= pag.mes_inicio).length : meses.length;
    const dias = Array.from({ length: 20 }, (_, k) => k + 1);
    const optDia = (sel) => `<option value="">Dia…</option>` + dias.map((d) => `<option ${String(sel) === String(d) ? "selected" : ""}>${d}</option>`).join("");
    const v = pag.parcelas ? C.parcelasOutra(cfg.valor_total, pag.parcelas) : null;
    return `<div class="card"><h2>Forma de pagamento</h2><p class="sub">Valor por casal: <b>${C.brl(cfg.valor_total)}</b>. Em qualquer opção, tudo deve estar pago até <b>20/11/2027</b>. Os vencimentos vão até o dia 20.</p>
      <div class="campo" data-campo="pag__forma"><div class="msg"></div>
      <div class="pag ${pag.forma === "avista" ? "sel" : ""}" data-forma="avista"><div class="tt">À vista</div><div class="vv">1 pagamento de ${C.brl(cfg.valor_total)}</div>
        <div class="extra"><div class="campo" data-campo="pag__data_avista"><label class="f">Data do pagamento <span class="req">*</span></label><input class="inp" type="date" data-p="data_avista" min="${ct.hoje}" max="${cfg.quitacao_ate}" value="${pag.data_avista || ""}"><div class="msg"></div></div></div></div>
      <div class="pag ${pag.forma === "11x" ? "sel" : ""} ${pode11 ? "" : "off"}" data-forma="11x"><div class="tt">11 parcelas de ${C.brl(cfg.parcela_11x)}</div><div class="vv">De janeiro a novembro de 2027${pode11 ? "" : " · disponível só até 31/01/2027"}</div>
        <div class="extra"><div class="campo" data-campo="pag__dia11"><label class="f">Dia do vencimento <span class="req">*</span></label><select class="inp" data-p="dia">${optDia(pag.forma === "11x" ? pag.dia : "")}</select><div class="msg"></div></div></div></div>
      <div class="pag ${pag.forma === "outra" ? "sel" : ""}" data-forma="outra"><div class="tt">Outra quantidade de parcelas</div><div class="vv">Vocês escolhem quantas parcelas e o mês de início</div>
        <div class="extra"><div class="grid">
          <div class="campo" data-campo="pag__mes_inicio"><label class="f">Mês da 1ª parcela <span class="req">*</span></label><select class="inp" data-p="mes_inicio"><option value="">Selecione…</option>${meses.map((m) => `<option value="${m}" ${pag.mes_inicio === m ? "selected" : ""}>${C.mesNome(m)}</option>`).join("")}</select><div class="msg"></div></div>
          <div class="campo" data-campo="pag__parcelas"><label class="f">Número de parcelas <span class="req">*</span></label><select class="inp" data-p="parcelas"><option value="">Selecione…</option>${Array.from({ length: maxParc }, (_, k) => k + 1).filter((n) => n >= 2).map((n) => `<option ${String(pag.parcelas) === String(n) ? "selected" : ""}>${n}</option>`).join("")}</select><div class="msg"></div></div>
          <div class="campo" data-campo="pag__diaout"><label class="f">Dia do vencimento <span class="req">*</span></label><select class="inp" data-p="dia">${optDia(pag.forma === "outra" ? pag.dia : "")}</select><div class="msg"></div></div>
          <div class="full" style="align-self:end">${v && pag.mes_inicio ? `<div class="alerta info" style="margin:0"><b>${pag.parcelas} parcelas de ${C.brl(v.base)}</b>${v.base !== v.ultima ? ` (a última de ${C.brl(v.ultima)})` : ""}, de ${C.mesNome(pag.mes_inicio)} a ${C.mesNome(C.addMes(pag.mes_inicio, pag.parcelas - 1))}</div>` : ""}</div>
        </div></div></div>
      </div>
      <div class="ct-box" style="margin-top:14px"><b>Dados para pagamento:</b> ${C.esc(cfg.pag_conta || "")}<br><b>Chave PIX:</b> ${C.esc(cfg.pag_pix || "")}</div></div>`;
  }

  // ------------------------------------------------------------ validação
  function validar(p) {
    const e = [];
    const req = (g, k, rot) => { if (!String((dados[g] || {})[k] || "").trim()) e.push([`${g}__${k}`, rot + " é obrigatório"]); };
    if (p === 1 || p === 2) {
      const g = p === 1 ? "esposo" : "esposa", x = dados[g], R = p === 1 ? "Esposo" : "Esposa";
      req(g, "nome", `${R}: nome completo`);
      if (x.nome && x.nome.trim().split(/\s+/).length < 2) e.push([`${g}__nome`, `${R}: digite o nome completo (nome e sobrenome)`]);
      req(g, "cpf", `${R}: CPF`); if (x.cpf && !U.cpfValido(x.cpf)) e.push([`${g}__cpf`, `${R}: CPF inválido. Confira os números`]);
      if (p === 2 && x.cpf && U.digitos(x.cpf) === U.digitos(dados.esposo.cpf)) e.push([`${g}__cpf`, "Esposa: o CPF é igual ao do esposo"]);
      req(g, "nascimento", `${R}: data de nascimento`); if (x.nascimento && (U.idade(x.nascimento) < 18 || U.idade(x.nascimento) > 110)) e.push([`${g}__nascimento`, `${R}: data de nascimento inválida`]);
      req(g, "rg", `${R}: RG`); req(g, "rg_orgao", `${R}: órgão emissor do RG`);
      req(g, "celular", `${R}: celular`); if (x.celular && U.digitos(x.celular).length < 10) e.push([`${g}__celular`, `${R}: celular incompleto (com DDD)`]);
      req(g, "email", `${R}: e-mail`); if (x.email && !U.emailValido(x.email)) e.push([`${g}__email`, `${R}: e-mail inválido`]);
      req(g, "camiseta", `${R}: tamanho da camiseta`); if (x.camiseta === "outro") req(g, "camiseta_outro", `${R}: qual tamanho de camiseta`);
      req(g, "calcado", `${R}: tamanho do calçado`);
      req(g, "restricao", `${R}: restrição alimentar ou de saúde (marque "Não tenho" se for o caso)`);
    }
    if (p === 3) {
      const c = dados.casal;
      req("casal", "cep", "CEP"); if (c.cep && U.digitos(c.cep).length !== 8) e.push(["casal__cep", "CEP incompleto"]);
      req("casal", "numero", "Número do endereço"); req("casal", "logradouro", "Endereço"); req("casal", "bairro", "Bairro");
      req("casal", "cidade", "Cidade"); req("casal", "uf", "UF"); req("casal", "casamento", "Data de casamento");
      req("casal", "membro", "Se são membros da Seara Viva"); if (c.membro === "nao") req("casal", "igreja", "Igreja que frequentam");
      req("casal", "convidado_por", "Convidados por"); req("casal", "emerg_nome", "Contato de emergência");
      req("casal", "emerg_parentesco", "Parentesco do contato de emergência");
      req("casal", "emerg_tel", "Telefone de emergência"); if (c.emerg_tel && U.digitos(c.emerg_tel).length < 10) e.push(["casal__emerg_tel", "Telefone de emergência incompleto"]);
      req("casal", "imagem", "Autorização de uso de imagem");
    }
    if (p === 4) {
      const cfg = ct.config;
      if (!pag.forma) e.push(["pag__forma", "Escolha uma forma de pagamento"]);
      if (pag.forma === "avista") { if (!pag.data_avista) e.push(["pag__data_avista", "Informe a data do pagamento à vista"]); else if (pag.data_avista < ct.hoje || pag.data_avista > cfg.quitacao_ate) e.push(["pag__data_avista", "A data deve ser entre hoje e 20/11/2027"]); }
      if (pag.forma === "11x" && !pag.dia) e.push(["pag__dia11", "Escolha o dia do vencimento"]);
      if (pag.forma === "outra") {
        if (!pag.mes_inicio) e.push(["pag__mes_inicio", "Escolha o mês da 1ª parcela"]);
        if (!pag.parcelas) e.push(["pag__parcelas", "Escolha o número de parcelas"]);
        else if (pag.mes_inicio && C.addMes(pag.mes_inicio, pag.parcelas - 1) > "2027-11") e.push(["pag__parcelas", "Com esse mês de início, a última parcela passaria de novembro/2027"]);
        if (!pag.dia) e.push(["pag__diaout", "Escolha o dia do vencimento"]);
      }
    }
    if (p === 5 && !$("#li")?.checked) e.push(["li", "Marque que leu o contrato completo"]);
    return e;
  }
  function mostrarErros(erros) {
    $$(".campo.erro").forEach((c) => c.classList.remove("erro"));
    const al = $("#alerta"); if (!al) return;
    if (!erros.length) { al.innerHTML = ""; return; }
    al.innerHTML = `<div class="alerta erro"><b>Falta preencher ou corrigir ${erros.length === 1 ? "1 item" : erros.length + " itens"}:</b><ul>${erros.map((x) => `<li>${C.esc(x[1])}</li>`).join("")}</ul></div>`;
    for (const [id, msg] of erros) { const c = $(`[data-campo="${id}"]`); if (c) { c.classList.add("erro"); const m = c.querySelector(".msg"); if (m) m.textContent = msg; } }
    al.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ------------------------------------------------------------ render
  function barra(atual) {
    return `<div class="passos">${PASSOS.map((t, k) => `<div class="passo ${k < atual ? "feito" : k === atual ? "atual" : ""}"><div class="b"></div>${t}</div>`).join("")}</div>`;
  }
  function render() {
    let corpo = "";
    if (passo === 0) {
      corpo = `<div class="hero"><div class="museo" style="color:var(--ouro);font-size:14px;letter-spacing:.1em">MINISTÉRIO SEARA VIVA</div><h1>Olá, ${C.esc(ct.nome)}!</h1>
        <p class="sub">Este é o contrato de vocês para o 9º Encontro de Casais 2027, de 03 a 05 de dezembro, no Quinta Santa Bárbara Eco Resort, em Pirenópolis-GO.</p>
        <span class="chip">Valor por casal: ${C.brl(ct.config.valor_total)}</span><span class="chip">11x de ${C.brl(ct.config.parcela_11x)}</span><span class="chip">Quitação até 20/11/2027</span></div>
        <div class="card"><h2>Como funciona</h2>
        <ol style="line-height:1.8;margin:0;padding-left:20px"><li>Preencham os dados do esposo, da esposa e do casal.</li><li>Escolham a forma de pagamento.</li><li>Leiam o contrato completo, já com os dados de vocês.</li><li>Cada um assina com o dedo na tela, confirmando o próprio CPF.</li><li>Pronto: o contrato assinado fica disponível para baixar em PDF.</li></ol>
        <div class="alerta info" style="margin-top:14px">O que vocês digitarem fica salvo a cada etapa. Se precisarem parar, é só abrir este mesmo link depois. O texto do contrato não pode ser alterado; vocês só preenchem os próprios dados. O contrato já está assinado pela organização.</div></div>`;
    } else if (passo === 1) corpo = formPessoa("esposo", "Dados do esposo");
    else if (passo === 2) corpo = formPessoa("esposa", "Dados da esposa");
    else if (passo === 3) corpo = formCasal();
    else if (passo === 4) corpo = formPagamento();
    else if (passo === 5) {
      corpo = `<div class="card"><h2>Leiam o contrato</h2><p class="sub">Este é o contrato completo, já com os dados de vocês. Confiram tudo. Se algo estiver errado, voltem e corrijam antes de concluir.</p>
        <div class="contrato rolar">${C.html(estadoLocal())}</div>
        <div class="campo" data-campo="li" style="margin-top:14px"><label class="check"><input type="checkbox" id="li"> Lemos o contrato completo e conferimos os nossos dados.</label><div class="msg"></div></div></div>`;
    }
    app.innerHTML = barra(passo) + `<div id="alerta"></div>` + corpo + `<div class="acoes">
      ${passo > 0 ? `<button class="btn sec" id="voltar">← Voltar</button>` : "<span></span>"}
      <button class="btn ${passo === 5 ? "ouro" : "pri"}" id="avancar">${passo === 0 ? "Começar" : passo === 5 ? "Concluir e ir para as assinaturas →" : "Próximo →"}</button></div>`;
    ligar();
    window.scrollTo({ top: 0 });
  }
  function estadoLocal() { return { ...ct, dados, pagamento: pag }; }

  function ligar() {
    $$("[data-g]").forEach((el) => {
      const ev = el.type === "radio" || el.tagName === "SELECT" || el.type === "date" ? "change" : "input";
      el.addEventListener(ev, () => {
        let v = el.value;
        if (el.dataset.mask === "cpf") v = el.value = U.mascaraCPF(v);
        if (el.dataset.mask === "tel") v = el.value = U.mascaraTel(v);
        if (el.dataset.mask === "cep") v = el.value = U.mascaraCEP(v);
        dados[el.dataset.g][el.dataset.k] = v;
        el.closest(".campo")?.classList.remove("erro");
        if (el.type === "radio") { $$(`input[name="${el.name}"]`).forEach((r) => r.closest(".opcao").classList.toggle("sel", r.checked)); }
        if (el.dataset.k === "camiseta") $(`#box_${el.dataset.g}_outro`).classList.toggle("oculto", v !== "outro");
        if (el.dataset.k === "membro") $("#box_igreja").classList.toggle("oculto", v !== "nao");
        if (el.dataset.k === "restricao") { const n = $(`[data-nenhuma="${el.dataset.g}"]`); if (n) n.checked = v === "Nenhuma"; }
        if (el.dataset.mask === "cep" && U.digitos(v).length === 8) buscarCEP(U.digitos(v));
      });
    });
    $$("[data-nenhuma]").forEach((ch) => ch.addEventListener("change", () => {
      const g = ch.dataset.nenhuma, inp = $(`[data-g="${g}"][data-k="restricao"]`);
      if (ch.checked) { inp.value = "Nenhuma"; dados[g].restricao = "Nenhuma"; } else if (inp.value === "Nenhuma") { inp.value = ""; dados[g].restricao = ""; }
      inp.closest(".campo").classList.remove("erro");
    }));
    $$(".pag[data-forma]").forEach((card) => card.addEventListener("click", (ev) => {
      if (card.classList.contains("off") || ev.target.closest(".extra")) return;
      const f = card.dataset.forma; if (pag.forma === f) return;
      pag = { forma: f }; render(); $("#alerta").innerHTML = "";
    }));
    $$("[data-p]").forEach((el) => el.addEventListener("change", () => {
      pag[el.dataset.p] = el.value;
      if (el.dataset.p === "mes_inicio" && pag.parcelas && C.addMes(pag.mes_inicio, pag.parcelas - 1) > "2027-11") pag.parcelas = "";
      if (el.dataset.p !== "data_avista") { const y = window.scrollY; render(); window.scrollTo(0, y); }
    }));
    $("#voltar")?.addEventListener("click", async () => { await salvar(); passo--; render(); });
    $("#avancar").addEventListener("click", avancar);
  }

  async function buscarCEP(cep) {
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`); const j = await r.json();
      if (j.erro) return;
      const set = (k, v) => { if (v && !dados.casal[k]) { dados.casal[k] = v; const el = $(`[data-g="casal"][data-k="${k}"]`); if (el) el.value = v; } };
      set("logradouro", j.logradouro); set("bairro", j.bairro); set("cidade", j.localidade); set("uf", j.uf);
    } catch (e) { /* sem internet para CEP: segue manual */ }
  }

  async function salvar() {
    if (salvando || passo === 0 && !ct.etapa) return;
    salvando = true;
    try { const { data, error } = await sb.rpc("ct_salvar", { p_token: token, p_dados: dados, p_pagamento: pag, p_etapa: passo }); if (error) throw error; ct = data; }
    catch (e) { U.toast(U.erroMsg(e), 4000); throw e; } finally { salvando = false; }
  }

  async function avancar() {
    const erros = validar(passo); if (erros.length) return mostrarErros(erros);
    const b = $("#avancar"); b.disabled = true;
    try {
      if (passo < 5) { passo++; await salvar(); render(); return; }
      await salvar();
      const { data, error } = await sb.rpc("ct_concluir", { p_token: token }); if (error) throw error;
      if (!data.ok) { mostrarErros(data.pendencias.map((t) => ["-", t])); b.disabled = false; return; }
      ct = data.contrato; telaAssinaturas();
    } catch (e) { b.disabled = false; U.toast(U.erroMsg(e), 4500); }
  }

  // ------------------------------------------------------------ assinaturas
  function telaAssinaturas() {
    const s = ct.assinaturas || {}, d = ct.dados;
    const card = (papel, rot) => {
      const nome = d[papel].nome;
      if (s[papel]) return `<div class="assin-card feito"><h2 style="margin:0 0 4px">✓ ${rot} assinou</h2><p class="sub" style="margin:0">${C.esc(nome)} · ${C.esc(C.dataHora(s[papel].assinado_em))}</p><img src="${s[papel].imagem}" style="max-height:60px;margin-top:8px"></div>`;
      return `<div class="assin-card" id="card_${papel}"><h2 style="margin:0 0 2px">Assinatura ${papel === "esposo" ? "do esposo" : "da esposa"}</h2><p class="sub" style="margin:0 0 12px">${C.esc(nome)}</p>
        <div class="campo" data-campo="${papel}__cpfconf"><label class="f">Confirme seu CPF <span class="req">*</span></label><input class="inp" inputmode="numeric" placeholder="000.000.000-00" id="cpf_${papel}"><div class="msg"></div></div>
        <div class="campo" data-campo="${papel}__pad" style="margin-top:12px"><label class="f">Assine com o dedo (ou o mouse) no quadro <span class="req">*</span></label>
          <div class="pad-box" id="pad_${papel}"><canvas></canvas><div class="base"></div><div class="ph">assine aqui</div></div>
          <button class="btn sec peq" style="margin-top:6px" data-limpar="${papel}">Limpar e assinar de novo</button><div class="msg"></div></div>
        <div class="campo" data-campo="${papel}__ck1"><label class="check"><input type="checkbox" id="ck1_${papel}"> Li e concordo com todas as cláusulas do contrato, em especial a Cláusula 4 (atraso no pagamento) e a Cláusula 5 (desistência).</label><div class="msg"></div></div>
        <div class="campo" data-campo="${papel}__ck2"><label class="check"><input type="checkbox" id="ck2_${papel}"> Declaro que as informações da Ficha de Inscrição são verdadeiras.</label><div class="msg"></div></div>
        <button class="btn ouro" data-assinar="${papel}" style="margin-top:6px">Assinar como ${papel}</button></div>`;
    };
    app.innerHTML = barra(6) + `<div id="alerta"></div>
      <div class="card"><h2>Assinaturas</h2><p class="sub">Os dados foram conferidos e travados. Agora cada cônjuge assina. Podem assinar no mesmo celular, um de cada vez, ou cada um abre este link no próprio aparelho.</p>
      <details><summary style="cursor:pointer;font-weight:700;color:var(--verde2)">Ver o contrato completo</summary><div class="contrato rolar" style="margin-top:10px">${C.html(ct)}</div></details></div>
      ${card("esposo", "Esposo")}${card("esposa", "Esposa")}
      <div class="acoes"><button class="btn perigo" id="corrigir">Corrigir os dados</button><span class="dica">Corrigir apaga as assinaturas já feitas.</span></div>`;
    const pads = {};
    ["esposo", "esposa"].forEach((p) => {
      if (s[p]) return;
      pads[p] = PadAssinatura($(`#pad_${p}`));
      const cpf = $(`#cpf_${p}`); cpf.addEventListener("input", () => (cpf.value = U.mascaraCPF(cpf.value)));
    });
    $$("[data-limpar]").forEach((b) => b.addEventListener("click", () => pads[b.dataset.limpar].limpar()));
    $$("[data-assinar]").forEach((b) => b.addEventListener("click", async () => {
      const p = b.dataset.assinar, erros = [], cpf = $(`#cpf_${p}`).value, R = p === "esposo" ? "Esposo" : "Esposa";
      if (!cpf) erros.push([`${p}__cpfconf`, `${R}: digite o seu CPF`]);
      else if (U.digitos(cpf) !== U.digitos(ct.dados[p].cpf)) erros.push([`${p}__cpfconf`, `${R}: o CPF não confere com o da ficha`]);
      if (pads[p].vazio()) erros.push([`${p}__pad`, `${R}: faça a sua assinatura no quadro`]);
      if (!$(`#ck1_${p}`).checked) erros.push([`${p}__ck1`, `${R}: marque que leu e concorda com as cláusulas`]);
      if (!$(`#ck2_${p}`).checked) erros.push([`${p}__ck2`, `${R}: marque que as informações são verdadeiras`]);
      if (erros.length) return mostrarErros(erros);
      b.disabled = true; b.textContent = "Assinando…";
      try {
        const { data, error } = await sb.rpc("ct_assinar", { p_token: token, p_papel: p, p_cpf: U.digitos(cpf), p_imagem: pads[p].png(), p_hash: ct.doc_hash });
        if (error) throw error; ct = data;
        if (ct.situacao === "assinado") telaConcluido(true); else { telaAssinaturas(); U.toast(`${R} assinou. Falta ${p === "esposo" ? "a esposa" : "o esposo"}.`, 3500); }
      } catch (e) { b.disabled = false; b.textContent = `Assinar como ${p}`; mostrarErros([[`${p}__pad`, U.erroMsg(e)]]); }
    }));
    $("#corrigir").addEventListener("click", async () => {
      if (!confirm("Voltar para corrigir os dados? As assinaturas já feitas serão apagadas e precisarão ser feitas de novo.")) return;
      try { const { data, error } = await sb.rpc("ct_corrigir", { p_token: token }); if (error) throw error; carregar(data); passo = 1; render(); }
      catch (e) { U.toast(U.erroMsg(e), 4000); }
    });
  }

  // ------------------------------------------------------------ concluído
  function telaConcluido(agora) {
    app.innerHTML = `<div class="hero"><div class="museo" style="color:var(--ouro);font-size:14px;letter-spacing:.1em">CONTRATO ASSINADO</div>
      <h1>${agora ? "Tudo certo, " : ""}${C.esc(ct.dados.esposo.nome.split(" ")[0])} e ${C.esc(ct.dados.esposa.nome.split(" ")[0])}!</h1>
      <p class="sub">Contrato assinado em ${C.esc(C.dataBR(ct.data_contrato))}. Código de verificação: <b style="color:#fff">${C.esc(ct.codigo)}</b></p></div>
      <div class="card centro"><p>Baixem e guardem o contrato assinado. Ele também fica disponível neste mesmo link.</p>
      <button class="btn ouro" id="pdf">⬇ Baixar contrato em PDF</button>
      <p class="dica" style="margin-top:14px">Forma de pagamento: ${C.esc(C.descreverPagamento(ct.pagamento, ct.config).resumo)}<br>PIX: ${C.esc(ct.config.pag_pix || "")} · Envie os comprovantes à equipe financeira do encontro.</p></div>
      <div class="contrato">${C.html(ct)}</div>`;
    $("#pdf").addEventListener("click", async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = "Gerando PDF…"; try { await C.baixarPDF(ct); } finally { b.disabled = false; b.textContent = "⬇ Baixar contrato em PDF"; } });
    window.scrollTo({ top: 0 });
  }

  iniciar();
})();
