/* Texto do contrato do 9º Encontro de Casais 2027 — versão base oficial (28/12/2026).
   O mesmo conteúdo gera a tela e o PDF. Não altere o texto sem atualizar contrato_versao no banco. */
(function () {
  const MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  const brl = (v) => "R$ " + Number(v).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dataBR = (iso) => { if (!iso) return ""; const [y, m, d] = String(iso).slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
  const dataExtenso = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-"); return `${Number(d)} de ${MESES[Number(m) - 1]} de ${y}`; };
  const cpfFmt = (c) => { const d = String(c || "").replace(/\D/g, ""); return d.length === 11 ? `${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6,9)}-${d.slice(9)}` : (c || ""); };
  const cpfMask = (c) => { const d = String(c || "").replace(/\D/g, ""); return d.length === 11 ? `***.${d.slice(3,6)}.${d.slice(6,9)}-**` : ""; };
  const dataHora = (ts) => ts ? new Date(ts).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "";

  // Parcelamento "outra quantidade": divide o total e ajusta a última parcela
  function parcelasOutra(total, n) {
    n = Number(n); if (!n) return null;
    const base = Math.floor((total / n) * 100) / 100;
    const ultima = Math.round((total - base * (n - 1)) * 100) / 100;
    return { base, ultima };
  }
  function mesNome(ym) { if (!ym) return ""; const [y, m] = ym.split("-"); return `${MESES[Number(m) - 1]}/${y}`; }
  function addMes(ym, k) { const [y, m] = ym.split("-").map(Number); const t = y * 12 + (m - 1) + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; }

  function descreverPagamento(p, cfg) {
    const total = Number(cfg.valor_total), p11 = Number(cfg.parcela_11x);
    if (!p || !p.forma) return { avista: "", x11: "", outra: "", resumo: "" };
    const out = { avista: "", x11: "", outra: "", resumo: "" };
    if (p.forma === "avista") {
      out.avista = `1 pagamento de **${brl(total)}**, com vencimento em **${dataBR(p.data_avista)}**`;
      out.resumo = `À vista: ${brl(total)} em ${dataBR(p.data_avista)}`;
    } else if (p.forma === "11x") {
      out.x11 = `11 parcelas mensais de **${brl(p11)}**, de **janeiro a novembro de 2027**, com vencimento no dia **${p.dia}** de cada mês`;
      out.resumo = `11 parcelas de ${brl(p11)} (jan a nov/2027), dia ${p.dia}`;
    } else if (p.forma === "outra") {
      const v = parcelasOutra(total, p.parcelas), fim = addMes(p.mes_inicio, Number(p.parcelas) - 1);
      const valor = v.base === v.ultima ? `**${brl(v.base)}**` : `**${brl(v.base)}** (a última de ${brl(v.ultima)})`;
      out.outra = `**${p.parcelas}** parcelas mensais de ${valor}, de **${mesNome(p.mes_inicio)}** a **${mesNome(fim)}**, com vencimento no dia **${p.dia}** de cada mês. A última parcela deve vencer até 20/11/2027`;
      out.resumo = `${p.parcelas} parcelas de ${brl(v.base)}${v.base === v.ultima ? "" : " (última " + brl(v.ultima) + ")"}, ${mesNome(p.mes_inicio)} a ${mesNome(fim)}, dia ${p.dia}`;
    }
    return out;
  }

  // Monta os blocos do contrato a partir do estado do casal (mesmo formato de ct_abrir)
  function blocos(ct) {
    const cfg = ct.config, p = ct.pagamento || {}, pg = descreverPagamento(p, cfg);
    const marca = (f) => (p.forma === f ? "( X )" : "(   )");
    const B = [];
    const h = (text) => B.push({ t: "h", text });
    const i = (n, text) => B.push({ t: "i", n, text });
    const par = (text, o = {}) => B.push({ t: "p", text, ...o });

    B.push({ t: "titulo" });
    h("Quadro-resumo");
    B.push({ t: "kv", rows: [
      ["Evento", "9º Encontro de Casais 2027, retiro cristão para casais"],
      ["Local e período", "Quinta Santa Bárbara Eco Resort, Pirenópolis-GO. Check-in às 14h de 03/12/2027 e checkout até as 11h de 05/12/2027"],
      ["O que está incluído", "Hospedagem do casal em apartamento categoria superluxo, 2 diárias com pensão completa (café da manhã, almoço e jantar), programação do encontro, palestras e outros."],
      ["Valor por casal", "**R$ 3.729,00** (três mil, setecentos e vinte e nove reais)"],
      ["Formas de pagamento", "À vista R$ 3.729,00 · 11 parcelas de R$ 339,00 (janeiro a novembro/2027) · ou outra quantidade de parcelas definida na Cláusula 3"],
      ["Quitação total", "Até **20/11/2027**"],
      ["Desistência", "Regras e valores na **Cláusula 5** (leia com atenção)"],
    ] });

    h("Partes");
    par(`**ORGANIZADORA: MINISTÉRIO SEARA VIVA**, organização religiosa, inscrita no CNPJ sob o nº 15.504.120/0001-01, com sede em Setor de Expansão Econômica, Quadra 14 lote 29, Sobradinho-DF, neste ato representada por seu pastor presidente, **Pr. Manoel Lopes Cançado Junior**, brasileiro, casado, portador CPF ${cfg.org_cpf || ""}.`);
    par("**CONTRATANTES:** o casal identificado na **Ficha de Inscrição** (Anexo I), que faz parte deste contrato. Os dois cônjuges assinam juntos e respondem **solidariamente** pelas obrigações aqui assumidas.");
    par("As partes firmam este contrato de adesão, regido pelo Código Civil e pelo Código de Defesa do Consumidor (Lei nº 8.078/1990), nas condições a seguir.");

    h("Cláusula 1 · Objeto");
    i("1.1", "Este contrato garante ao casal **uma vaga** no 9º Encontro de Casais 2027, com a hospedagem, a alimentação e a programação descritas no Quadro-resumo.");
    i("1.2", "A ORGANIZADORA reserva e paga o hotel em nome do grupo, organiza a programação (palestras, cultos e dinâmicas e outros). Ela não é dona do hotel nem responde pelos serviços que são próprios dele.");

    h("Cláusula 2 · O que não está incluído");
    i("2.1", "Não estão incluídos e são pagos pelo casal, diretamente ao hotel, no check-out: bebidas (alcoólicas ou não) também nas refeições, frigobar, lavanderia, passeios, serviços de SPA ou de lazer pagos, ligações e qualquer outro consumo extra.");
    i("2.2", "O transporte de ida e volta ao hotel, assim como as despesas de viagem, são de responsabilidade do casal.");
    i("2.3", "Não está incluída a hospedagem de filhos ou de outros acompanhantes (ver Cláusula 8.3).");

    h("Cláusula 3 · Preço e forma de pagamento");
    i("3.1", "O valor do encontro é de **R$ 3.729,00 (três mil, setecentos e vinte e nove reais) por casal**, que cobre hospedagem, alimentação, palestras, outros e os custos de organização. O casal escolhe uma das opções abaixo:");
    B.push({ t: "tbl", head: ["Opção", "Forma", "Valores e vencimentos"], widths: [12, 22, 66], rows: [
      [marca("avista"), "**À vista**", pg.avista || "1 pagamento de **R$ 3.729,00**, com vencimento em ____/____/2027", p.forma === "avista"],
      [marca("11x"), "**11 parcelas**", pg.x11 || "11 parcelas mensais de **R$ 339,00**, de **janeiro a novembro de 2027**, com vencimento no dia ______ de cada mês", p.forma === "11x"],
      [marca("outra"), "**Outra quantidade**", pg.outra || "______ parcelas mensais de R$ ______________, de ______/2027 a ______/2027, com vencimento no dia ______ de cada mês. A última parcela deve vencer até 20/11/2027", p.forma === "outra"],
    ] });
    i("3.2", "Os pagamentos devem ser feitos **somente** na conta do Ministério Seara Viva indicada abaixo. Pagamentos feitos a terceiros ou em outra conta não serão reconhecidos, salvo se a ORGANIZADORA confirmar por escrito que os recebeu.");
    B.push({ t: "box", lines: [`**Dados para pagamento:** ${cfg.pag_conta || ""}`, `**Chave PIX:** ${cfg.pag_pix || ""}`] });
    i("3.3", "Após cada pagamento, o casal envia o comprovante à equipe financeira do encontro. A ORGANIZADORA confirma o recebimento e, quando pedido, informa a qualquer momento quanto já foi pago e quanto falta.");
    i("3.4", "Em qualquer opção, o valor total deve estar **quitado até 20/11/2027**, para que a ORGANIZADORA possa concluir o pagamento ao hotel antes do evento. O casal pode adiantar parcelas a qualquer momento, sem descontos.");
    i("3.5", "Descontos ou condições especiais só valem se forem combinados por escrito com a ORGANIZADORA.");

    h("Cláusula 4 · Atraso no pagamento");
    i("4.1", "A parcela paga com atraso tem **multa de 2%** e **juros de 1% ao mês**, calculados por dia de atraso, conforme o art. 52, §1º, do Código de Defesa do Consumidor.");
    i("4.2", "Se o casal ficar mais de 30 dias em atraso, a ORGANIZADORA envia um aviso por WhatsApp ou e-mail, e o casal tem **15 dias** para regularizar. Sem regularização, a ORGANIZADORA pode encerrar o contrato e liberar a vaga, aplicando as regras de desistência da Cláusula 5 conforme a data do encerramento.");
    i("4.3", "A participação no encontro depende da quitação total até a data da Cláusula 3.4.");

    h("Cláusula 5 · Desistência do casal");
    B.push({ t: "alert", text: "**Atenção:** esta cláusula limita a devolução de valores e por isso está em destaque, como exige o art. 54, §4º, do Código de Defesa do Consumidor. A ORGANIZADORA paga o hotel e encomenda kits, camisetas e outros com antecedência, e o hotel tem data limite para reduzir o número de apartamentos sem multa." });
    i("5.1", "A desistência deve ser comunicada por escrito (WhatsApp ou e-mail aos contatos da Cláusula 11). Vale a data do recebimento do aviso.");
    B.push({ t: "tbl", head: ["Quando o casal desiste", "O que acontece com o valor"], widths: [32, 68], destaque: true, rows: [
      ["**Até 7 dias após assinar**", "Devolução de **100%** do que foi pago"],
      ["**Do 8º dia até 31/03/2027**", "Devolução do que foi pago, retidos **30%** dos valores pagos"],
      ["**De 01/04/2027 até 03/07/2027**", "Devolução do que foi pago, retidos **50%** dos valores pagos"],
      ["**A partir de 03/07/2027**", "Fica devido o custo já assumido pelo casal, fixado em **R$ 3.164,00** (hospedagem R$ 2.364,00 + kit R$ 800,00). O que tiver sido pago acima disso é devolvido; se tiver sido pago menos, o casal paga a diferença"],
      ["**De 04/07/2027 até 04/09/2027**", "**Vaga ocupada por outro casal.** a vaga poderá ser ocupada por um casal da lista de espera ou indicado pelo casal desistente, sendo a negociação dos valores já pagos realizada entre o casal desistente e o novo casal. A organização não participa dessa negociação, aplica-se apenas a retenção de **10%** dos valores pagos e assinatura de contrato com o novo casal que assume a quitação das parcelas que faltam."],
    ] });
    i("5.2", "**Motivo de força maior.** Em caso de falecimento de um dos cônjuges ou de parente de primeiro grau, doença grave ou internação, ou gravidez com recomendação médica de não viajar, comprovados por documento, a ORGANIZADORA devolve **50%** do que foi pago.");
    i("5.4", "As devoluções são feitas em até **30 dias** após o pedido, na conta indicada pelo casal. Quando passarem de R$ 1.000,00, podem ser divididas em até 3 parcelas mensais.");
    i("5.5", "O não comparecimento ao encontro sem aviso, a saída antes do fim ou retirada por comportamento que desrespeite os participantes, a equipe ou o hotel não dá direito a devolução.");

    h("Cláusula 6 · Transferência da vaga");
    i("6.1", "O casal pode indicar outro casal para ficar com a sua vaga, desde que a ORGANIZADORA aprove e que a troca seja feita até **04/09/2027**, prazo em que a lista de hóspedes é enviada ao hotel.");
    i("6.2", "Na transferência, os valores já pagos passam a valer para o novo casal, que assina um novo contrato e assume o saldo restante. A ORGANIZADORA retém uma taxa de **10% dos valores pagos**. O acerto financeiro entre os dois casais é feito entre eles.");

    h("Cláusula 7 · Mudanças e cancelamento pela organizadora");
    i("7.1", "A ORGANIZADORA pode ajustar a data, local e a programação, os horários e os preletores, mantendo a natureza e a qualidade do encontro.");
    i("7.2", "Se a **data ou o local** mudarem por decisão da ORGANIZADORA, o casal pode desistir e recebe de volta **90%** do que pagou.");
    i("7.3", "Se a ORGANIZADORA cancelar o encontro, devolve **100%** dos valores pagos em até 30 dias.");
    i("7.4", "Se o encontro não puder acontecer por caso fortuito ou força maior (por exemplo: fechamento do hotel, calamidade ou ordem das autoridades), o casal escolhe entre: (a) crédito integral para a nova data; ou (b) devolução do que pagou, descontados apenas os custos que a ORGANIZADORA comprovar que não conseguiu recuperar, com prestação de contas ao casal.");

    h("Cláusula 8 · Regras do encontro e do hotel");
    i("8.1", "O casal se compromete a cumprir os horários da programação e as regras do hotel, que serão enviadas com pelo menos 3 dias de antecedência. Entre elas: não é permitido entrar no hotel com caixas de som ou animais.");
    i("8.2", "O checkout deve ser feito até as **11h de 05/12/2027**. Diárias, taxas ou multas que o hotel cobrar por atraso ou por consumo extra são pagas pelo casal.");
    i("8.3", "Por ser um encontro voltado ao casamento, **não é permitida a presença de filhos** ou de outros acompanhantes no hotel e nas atividades do encontro.");
    i("8.4", "Danos causados pelo casal ao apartamento ou às áreas do hotel são de sua responsabilidade e devem ser ressarcidos ao hotel ou à ORGANIZADORA, se ela tiver sido cobrada.");
    i("8.5", "Problemas no apartamento (limpeza, manutenção, chaves) devem ser tratados diretamente na recepção do hotel. A equipe do encontro ajuda sempre que possível.");
    i("8.6", "A ORGANIZADORA e o hotel não respondem por objetos, bagagens ou valores perdidos ou esquecidos, salvo os entregues formalmente à guarda do hotel.");
    i("8.7", "Comportamento que desrespeite os participantes, a equipe ou o hotel pode levar ao desligamento do casal, após advertência. Nesse caso, aplicam-se as regras de desistência da Cláusula 5.");

    h("Cláusula 9 · Saúde");
    i("9.1", "Cada cônjuge é responsável pela própria saúde e pelos medicamentos de que precisar. Restrições alimentares e informações de saúde relevantes devem ser informadas na Ficha de Inscrição, para que a ORGANIZADORA as repasse ao hotel.");

    h("Cláusula 10 · Dados pessoais e uso de imagem");
    i("10.1", "Os dados da Ficha de Inscrição são usados somente para a inscrição, a comunicação sobre o encontro e a lista de hóspedes que o hotel exige (nome completo, CPF e data de nascimento), conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018). Eles não são vendidos nem repassados a outros, salvo ao hotel ou por obrigação legal, e podem ser guardados por até 5 anos para prestação de contas. O casal pode pedir a qualquer momento acesso, correção ou exclusão dos dados que não forem mais necessários.");
    i("10.2", "O encontro será fotografado e filmado. O casal autoriza, sem custo, o uso de sua imagem em materiais e redes sociais do Ministério Seara Viva, **sem fins comerciais**. A autorização pode ser recusada na Ficha de Inscrição ou cancelada depois, por escrito, para usos futuros.");

    h("Cláusula 11 · Comunicação");
    i("11.1", "Avisos, cobranças e pedidos entre as partes são válidos quando enviados por WhatsApp ou e-mail aos contatos da Ficha de Inscrição (para o casal) e aos contatos abaixo (para a ORGANIZADORA). Mudanças de contato devem ser avisadas.");
    par(`Contatos da ORGANIZADORA: ${cfg.org_contatos || ""}.`, { indent: true });

    h("Cláusula 12 · Disposições gerais");
    i("12.1", "A tolerância de uma das partes com o descumprimento de alguma cláusula não altera o contrato nem impede que ela seja exigida depois.");
    i("12.2", "Se alguma cláusula for considerada inválida, as demais continuam valendo.");
    i("12.3", "Situações não previstas neste contrato serão resolvidas de comum acordo, de boa-fé, com base na lei.");
    i("12.4", "Este contrato pode ser assinado em papel ou eletronicamente (por exemplo, pelo gov.br), conforme a Lei nº 14.063/2020 e a MP nº 2.200-2/2001. Assinado pelas partes e por duas testemunhas, vale como título executivo extrajudicial (art. 784, III, do Código de Processo Civil).");

    h("Cláusula 13 · Foro");
    i("13.1", "As partes vão buscar primeiro uma solução amigável. Não havendo acordo, fica eleito o foro de **Sobradinho-DF**, sem prejuízo do direito do casal de propor ação no foro do seu domicílio (art. 101, I, do Código de Defesa do Consumidor).");

    par("Por estarem de acordo, as partes assinam este contrato em duas vias de igual teor, ou eletronicamente.");
    const dia = ct.data_contrato || ct.hoje;
    par(`Brasília-DF, ${dataExtenso(dia)}.`, { right: true, auto: !ct.data_contrato });
    B.push({ t: "assinaturas" });
    B.push({ t: "anexo" });
    if (ct.situacao === "assinado") B.push({ t: "registro" });
    return B;
  }

  // Linhas do Anexo I (ficha) a partir dos dados
  function ficha(ct) {
    const d = ct.dados || {}, e = d.esposo || {}, a = d.esposa || {}, c = d.casal || {}, cfg = ct.config;
    const pessoa = (x) => [
      ["Nome completo", x.nome], ["CPF", cpfFmt(x.cpf)], ["RG / órgão emissor", [x.rg, x.rg_orgao].filter(Boolean).join(" · ")],
      ["Data de nascimento", dataBR(x.nascimento)], ["Celular (WhatsApp)", x.celular], ["E-mail", x.email],
      ["Tamanhos", (x.camiseta ? "Camiseta: " + (x.camiseta === "outro" ? (x.camiseta_outro || "outro") : x.camiseta) : "") + (x.calcado ? " · Calçado: " + x.calcado : "")],
      ["Restrição alimentar / saúde", x.restricao],
    ];
    const end = [c.logradouro, c.numero, c.complemento, c.bairro].filter(Boolean).join(", ");
    return [
      { sec: "ESPOSO", rows: pessoa(e) },
      { sec: "ESPOSA", rows: pessoa(a) },
      { sec: "DADOS DO CASAL", rows: [
        ["Endereço completo", end], ["Cidade / UF / CEP", [c.cidade, c.uf, c.cep].filter(Boolean).join(" / ")],
        ["Data de casamento", dataBR(c.casamento)],
        ["Membro da Seara Viva?", c.membro === "sim" ? "Sim" : c.membro === "nao" ? "Não · Igreja que frequenta: " + (c.igreja || "") : ""],
        ["Convidado por", c.convidado_por],
        ["Contato de emergência", [c.emerg_nome, c.emerg_parentesco, c.emerg_tel].filter(Boolean).join(" · ")],
        ["Uso de imagem (Cl. 10.2)", c.imagem === "autoriza" ? "Autorizamos" : c.imagem === "nao" ? "Não autorizamos" : ""],
        ["Forma de pagamento (Cl. 3)", descreverPagamento(ct.pagamento, cfg).resumo],
      ] },
    ];
  }

  // ------------------------------------------------------------ HTML
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  const md = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");

  function assinaturaHTML(rotulo, nome, img, quando) {
    return `<div class="sig"><div class="sig-img">${img ? `<img src="${img}" alt="assinatura">` : `<span class="sig-pend">aguardando assinatura</span>`}</div>
      <div class="sig-line"><b>${esc(rotulo)}</b><br>${esc(nome || "")}${quando ? `<br><small>Assinado eletronicamente em ${esc(dataHora(quando))}</small>` : ""}</div></div>`;
  }

  function html(ct) {
    const cfg = ct.config, s = ct.assinaturas || {}, d = ct.dados || {};
    let out = "";
    for (const b of blocos(ct)) {
      if (b.t === "titulo") out += `<div class="ct-title"><h1>CONTRATO DE ADESÃO E INSCRIÇÃO</h1><h2>9º ENCONTRO DE CASAIS 2027 · MINISTÉRIO SEARA VIVA</h2><p>03 a 05 de dezembro de 2027 · Quinta Santa Bárbara Eco Resort · Pirenópolis-GO</p></div>`;
      else if (b.t === "h") out += `<h3 class="ct-h">${esc(b.text)}</h3>`;
      else if (b.t === "p") out += `<p class="ct-p${b.right ? " right" : ""}${b.indent ? " indent" : ""}">${md(b.text)}${b.auto ? ' <span class="tag-auto">data automática</span>' : ""}</p>`;
      else if (b.t === "i") out += `<p class="ct-i"><span class="n">${b.n}</span>${md(b.text)}</p>`;
      else if (b.t === "kv") out += `<table class="ct-kv">${b.rows.map((r) => `<tr><th>${esc(r[0])}</th><td>${md(r[1])}</td></tr>`).join("")}</table>`;
      else if (b.t === "tbl") out += `<table class="ct-tbl${b.destaque ? " destaque" : ""}"><tr>${b.head.map((x, k) => `<th style="width:${b.widths[k]}%">${esc(x)}</th>`).join("")}</tr>${b.rows.map((r) => `<tr class="${r[3] ? "sel" : ""}">${r.slice(0, b.head.length).map((x) => `<td>${md(x)}</td>`).join("")}</tr>`).join("")}</table>`;
      else if (b.t === "box") out += `<div class="ct-box">${b.lines.map((l) => `<div>${md(l)}</div>`).join("")}</div>`;
      else if (b.t === "alert") out += `<div class="ct-alert">${md(b.text)}</div>`;
      else if (b.t === "assinaturas") {
        out += `<div class="sigs">
          ${assinaturaHTML("CONTRATANTE (esposo)", d.esposo && d.esposo.nome, s.esposo && s.esposo.imagem, s.esposo && s.esposo.assinado_em)}
          ${assinaturaHTML("CONTRATANTE (esposa)", d.esposa && d.esposa.nome, s.esposa && s.esposa.imagem, s.esposa && s.esposa.assinado_em)}
          ${assinaturaHTML("MINISTÉRIO SEARA VIVA", cfg.org_nome + " · " + cfg.org_cargo, cfg.org_assinatura, cfg.org_assinado_em)}
          ${cfg.t1_nome ? assinaturaHTML("TESTEMUNHA 1", cfg.t1_nome + (cfg.t1_cpf ? " · CPF " + cpfFmt(cfg.t1_cpf) : ""), cfg.t1_assinatura, cfg.t1_assinado_em) : ""}
          ${cfg.t2_nome ? assinaturaHTML("TESTEMUNHA 2", cfg.t2_nome + (cfg.t2_cpf ? " · CPF " + cpfFmt(cfg.t2_cpf) : ""), cfg.t2_assinatura, cfg.t2_assinado_em) : ""}
        </div>`;
      } else if (b.t === "anexo") {
        out += `<h3 class="ct-h anexo">Anexo I · Ficha de inscrição do casal</h3>`;
        for (const sec of ficha(ct)) out += `<table class="ct-ficha"><tr><th colspan="2" class="sec">${sec.sec}</th></tr>${sec.rows.map((r) => `<tr><th>${esc(r[0])}</th><td>${esc(r[1] || "")}</td></tr>`).join("")}</table>`;
      } else if (b.t === "registro") out += registroHTML(ct);
    }
    return out;
  }

  function registroHTML(ct) {
    const s = ct.assinaturas || {}, cfg = ct.config, url = location.origin + "/contratos/v/?c=" + ct.codigo;
    const row = (r, n, cpf, q, ip) => `<tr><td>${esc(r)}</td><td>${esc(n)}</td><td>${esc(cpf)}</td><td>${esc(dataHora(q))}</td><td>${esc(ip || "")}</td></tr>`;
    return `<h3 class="ct-h">Registro das assinaturas eletrônicas</h3>
      <table class="ct-tbl reg"><tr><th>Papel</th><th>Nome</th><th>CPF</th><th>Data e hora (Brasília)</th><th>IP</th></tr>
      ${row("Esposo", s.esposo?.nome, cpfMask(s.esposo?.cpf), s.esposo?.assinado_em, s.esposo?.ip)}
      ${row("Esposa", s.esposa?.nome, cpfMask(s.esposa?.cpf), s.esposa?.assinado_em, s.esposa?.ip)}
      ${row("Organizadora", cfg.org_nome, "", cfg.org_assinado_em, "")}</table>
      <p class="ct-p small">Código de verificação: <b>${esc(ct.codigo)}</b> · confira em ${esc(url)}<br>Impressão digital do documento (SHA-256): <span class="mono">${esc(ct.doc_hash)}</span><br>Versão do contrato: ${esc(cfg.contrato_versao)}</p>`;
  }

  // ------------------------------------------------------------ PDF (pdfmake)
  function mdPDF(s) {
    return String(s ?? "").split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) => t.startsWith("**") ? { text: t.slice(2, -2), bold: true } : t);
  }
  async function imgData(url) {
    const r = await fetch(url); const b = await r.blob();
    return await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); });
  }
  const G = "#233021", GOLD = "#C9A063", SAND = "#F6F0E2", GREY = "#6B6455";

  async function pdf(ct) {
    const logo = await imgData("/contratos/assets/logo-verde.png");
    const cfg = ct.config, s = ct.assinaturas || {}, d = ct.dados || {};
    const content = [];
    const sigCell = (rotulo, nome, img, quando) => ({ stack: [
      img ? { image: img, fit: [170, 55], alignment: "center", margin: [0, 4, 0, 2] } : { text: " ", margin: [0, 30, 0, 0] },
      { canvas: [{ type: "line", x1: 10, y1: 0, x2: 230, y2: 0, lineWidth: 0.8, lineColor: G }] },
      { text: rotulo, bold: true, color: G, fontSize: 9, alignment: "center", margin: [0, 3, 0, 0] },
      { text: nome || "", fontSize: 8.5, color: GREY, alignment: "center" },
      quando ? { text: "Assinado eletronicamente em " + dataHora(quando), fontSize: 7, color: GREY, alignment: "center" } : "",
    ], margin: [0, 6, 0, 6] });
    for (const b of blocos(ct)) {
      if (b.t === "titulo") content.push(
        { text: "CONTRATO DE ADESÃO E INSCRIÇÃO", fontSize: 17, bold: true, color: G, alignment: "center", margin: [0, 0, 0, 2] },
        { text: "9º ENCONTRO DE CASAIS 2027 · MINISTÉRIO SEARA VIVA", fontSize: 11, bold: true, color: GOLD, alignment: "center" },
        { text: "03 a 05 de dezembro de 2027 · Quinta Santa Bárbara Eco Resort · Pirenópolis-GO", fontSize: 9, color: GREY, alignment: "center", margin: [0, 2, 0, 8] });
      else if (b.t === "h") content.push({ text: b.text.toUpperCase(), bold: true, color: G, fontSize: 11, margin: [0, 10, 0, 2] },
        { canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1, lineColor: GOLD }], margin: [0, 0, 0, 5] });
      else if (b.t === "p") content.push({ text: [...mdPDF(b.text)], alignment: b.right ? "right" : "justify", margin: [b.indent ? 22 : 0, 0, 0, 6] });
      else if (b.t === "i") content.push({ columns: [{ width: 26, text: b.n, bold: true, color: G }, { width: "*", text: mdPDF(b.text), alignment: "justify" }], margin: [0, 0, 0, 5] });
      else if (b.t === "kv") content.push({ table: { widths: [120, "*"], body: b.rows.map((r) => [{ text: r[0], bold: true, color: G, fillColor: SAND, fontSize: 9.5 }, { text: mdPDF(r[1]), fontSize: 9.5 }]) }, layout: lay(), margin: [0, 0, 0, 6] });
      else if (b.t === "tbl") content.push({ table: { headerRows: 1, widths: b.widths.map((w) => w + "%"),
          body: [b.head.map((x) => ({ text: x, bold: true, color: "#fff", fillColor: G, fontSize: 9 })),
                 ...b.rows.map((r) => r.slice(0, b.head.length).map((x, k) => ({ text: mdPDF(x), fontSize: 9, fillColor: r[3] ? "#FBF1D8" : (b.destaque && k === 0 ? SAND : null), alignment: (!b.destaque && k === 0) ? "center" : "left" })))] },
        layout: lay(), margin: [0, 2, 0, 8] });
      else if (b.t === "box") content.push({ table: { widths: ["*"], body: [[{ stack: b.lines.map((l) => ({ text: mdPDF(l), margin: [0, 1, 0, 1] })), fillColor: SAND, margin: [6, 4, 6, 4] }]] }, layout: { hLineWidth: () => 0, vLineWidth: (i) => (i === 0 ? 3 : 0), vLineColor: () => GOLD }, margin: [0, 0, 0, 8] });
      else if (b.t === "alert") content.push({ table: { widths: ["*"], body: [[{ text: mdPDF(b.text), fillColor: SAND, margin: [6, 4, 6, 4], alignment: "justify" }]] }, layout: { hLineWidth: () => 0, vLineWidth: (i) => (i === 0 ? 3 : 0), vLineColor: () => GOLD }, margin: [0, 0, 0, 6] });
      else if (b.t === "assinaturas") {
        const cells = [
          sigCell("CONTRATANTE (esposo)", d.esposo?.nome, s.esposo?.imagem, s.esposo?.assinado_em),
          sigCell("CONTRATANTE (esposa)", d.esposa?.nome, s.esposa?.imagem, s.esposa?.assinado_em),
          sigCell("MINISTÉRIO SEARA VIVA", cfg.org_nome + " · " + cfg.org_cargo, cfg.org_assinatura, cfg.org_assinado_em),
        ];
        if (cfg.t1_nome) cells.push(sigCell("TESTEMUNHA 1", cfg.t1_nome + (cfg.t1_cpf ? " · CPF " + cpfFmt(cfg.t1_cpf) : ""), cfg.t1_assinatura, cfg.t1_assinado_em));
        if (cfg.t2_nome) cells.push(sigCell("TESTEMUNHA 2", cfg.t2_nome + (cfg.t2_cpf ? " · CPF " + cpfFmt(cfg.t2_cpf) : ""), cfg.t2_assinatura, cfg.t2_assinado_em));
        if (cells.length % 2) cells.push({ text: "" });
        const body = []; for (let k = 0; k < cells.length; k += 2) body.push([cells[k], cells[k + 1]]);
        const dataPar = content.pop(), fecho = content.pop();
        content.push({ stack: [fecho, dataPar, { table: { widths: ["*", "*"], body, dontBreakRows: true }, layout: "noBorders", margin: [0, 6, 0, 0] }], unbreakable: true });
      } else if (b.t === "anexo") {
        content.push({ text: "ANEXO I · FICHA DE INSCRIÇÃO DO CASAL", pageBreak: "before", fontSize: 14, bold: true, color: G, alignment: "center", margin: [0, 0, 0, 8] });
        for (const sec of ficha(ct)) content.push({ table: { widths: [150, "*"], body: [
          [{ text: sec.sec, colSpan: 2, bold: true, color: "#fff", fillColor: G, fontSize: 9 }, {}],
          ...sec.rows.map((r) => [{ text: r[0], bold: true, color: G, fillColor: SAND, fontSize: 9 }, { text: r[1] || "", fontSize: 9 }])] }, layout: lay(), margin: [0, 0, 0, 6] });
      } else if (b.t === "registro") {
        const url = location.origin + "/contratos/v/?c=" + ct.codigo;
        const r = (p, n, c, q, ip) => [p, n || "", c, dataHora(q), ip || ""].map((t) => ({ text: t, fontSize: 8.5 }));
        content.push({ text: "REGISTRO DAS ASSINATURAS ELETRÔNICAS", bold: true, color: G, fontSize: 11, margin: [0, 14, 0, 4] },
          { table: { headerRows: 1, widths: [60, "*", 70, 95, 70], body: [
            ["Papel", "Nome", "CPF", "Data e hora (Brasília)", "IP"].map((t) => ({ text: t, bold: true, color: "#fff", fillColor: G, fontSize: 8.5 })),
            r("Esposo", s.esposo?.nome, cpfMask(s.esposo?.cpf), s.esposo?.assinado_em, s.esposo?.ip),
            r("Esposa", s.esposa?.nome, cpfMask(s.esposa?.cpf), s.esposa?.assinado_em, s.esposa?.ip),
            r("Organizadora", cfg.org_nome, "", cfg.org_assinado_em, "")] }, layout: lay() },
          { text: [{ text: "Código de verificação: ", color: GREY }, { text: ct.codigo, bold: true }, { text: "  ·  confira em " + url, color: GREY }], fontSize: 8.5, margin: [0, 6, 0, 2] },
          { text: "Impressão digital do documento (SHA-256): " + ct.doc_hash, fontSize: 7.5, color: GREY },
          { text: "Versão do contrato: " + cfg.contrato_versao + ". Assinaturas feitas por link exclusivo do casal, com conferência de CPF, aceite das cláusulas e registro de data, hora e IP (Lei nº 14.063/2020, art. 4º, I).", fontSize: 7.5, color: GREY, margin: [0, 2, 0, 0] });
      }
    }
    const nome = (d.esposo?.nome || ct.nome || "casal").split(" ")[0] + (d.esposa?.nome ? " e " + d.esposa.nome.split(" ")[0] : "");
    const doc = {
      pageSize: "A4", pageMargins: [40, 62, 40, 48],
      defaultStyle: { font: "Roboto", fontSize: 10, lineHeight: 1.18, color: "#26302A" },
      info: { title: "Contrato 9º Encontro de Casais 2027 - " + nome, author: "Ministério Seara Viva" },
      header: () => ({ margin: [40, 18, 40, 0], columns: [{ image: logo, width: 110 }, { text: "9º Encontro de Casais 2027 · Contrato de adesão", alignment: "right", fontSize: 7.5, color: GREY, margin: [0, 10, 0, 0] }] }),
      footer: (cur, tot) => ({ margin: [40, 14, 40, 0], columns: [
        { text: ct.codigo ? "Código de verificação " + ct.codigo : "Documento em preenchimento, sem validade", fontSize: 7.5, color: GREY },
        { text: `Página ${cur} de ${tot}`, alignment: "right", fontSize: 7.5, color: GREY }] }),
      content,
    };
    const arquivo = `Contrato 9º Encontro de Casais 2027 - ${nome}.pdf`;
    return { doc, arquivo };
  }
  function lay() {
    return { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => "#D9CBB0", vLineColor: () => "#D9CBB0", paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 3, paddingBottom: () => 3 };
  }
  async function baixarPDF(ct) {
    const { doc, arquivo } = await pdf(ct);
    pdfMake.createPdf(doc).download(arquivo);
  }

  window.Contrato = { blocos, html, pdf, baixarPDF, ficha, descreverPagamento, parcelasOutra, brl, dataBR, dataExtenso, cpfFmt, cpfMask, dataHora, mesNome, addMes, esc, md, MESES };
})();
