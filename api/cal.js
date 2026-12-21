// Calendário assinável (.ics) — um link por pessoa.
// O celular busca este endereço de tempos em tempos e recebe a agenda atualizada.
// Usa só a chave pública: o banco devolve os eventos apenas se o link estiver ativo.

const SUPABASE_URL = "https://xgzkkhhiaitrymronpfr.supabase.co";
const SUPABASE_KEY = "sb_publishable_eDRBWzYJrhYUNqHkQmtxdw_EY5eqBdh";

const DEPS = {
  fixas: "Seara Viva", conselho: "Conselho Seara Viva", lideranca: "Liderança Seara Viva",
  acolhimento: "Seara Acolhimento", adoradora: "Seara Adoradora", baby: "Seara Baby",
  casais: "Seara Casais", cursos: "Cursos", eventos: "Seara Eventos", feminina: "Seara Feminina",
  ide: "Seara IDE", inclusao: "Seara Inclusão", jovem: "Seara Jovem", kids: "Seara Kids",
  louvor: "Seara Louvor", masculina: "Seara Masculina", multimidia: "Seara Multimídia",
  recepcao: "Seara Recepção", samaritana: "Seara Samaritana", teatro: "Seara Teatro", teens: "Seara Teens",
};

const pad = (n) => String(n).padStart(2, "0");
const txt = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const dobra = (l) => { const out = []; let s = l; while (Buffer.byteLength(s, "utf8") > 74) { let n = 73; while (Buffer.byteLength(s.slice(0, n), "utf8") > 73) n--; out.push(s.slice(0, n)); s = " " + s.slice(n); } out.push(s); return out.join("\r\n"); };
const dia = (d) => d.replace(/-/g, "");
const mais1 = (d) => { const [y, m, x] = d.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, x + 1)); return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}`; };
const mais1iso = (d) => { const s = mais1(d); return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`; };
const hora = (t) => t.replace(":", "") + "00";

function ics(nome, deps, eventos) {
  const titulo = "Seara Viva" + (deps && deps.length ? " · " + deps.map((d) => (DEPS[d] || d).replace(/^Seara /, "")).join(", ") : "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ministerio Seara Viva//Agenda//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:" + txt(titulo), "X-WR-CALDESC:" + txt("Agenda do Ministério Seara Viva — link de " + nome),
    "X-WR-TIMEZONE:America/Sao_Paulo", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
    "BEGIN:VTIMEZONE", "TZID:America/Sao_Paulo", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:-0300", "TZOFFSETTO:-0300", "TZNAME:-03", "END:STANDARD", "END:VTIMEZONE"];
  for (const e of eventos) {
    const ult = e.data_fim || e.data;
    const mod = e.atualizado_em ? new Date(e.atualizado_em).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z" : stamp;
    L.push("BEGIN:VEVENT", "UID:" + e.id + "@agenda.searaviva", "DTSTAMP:" + stamp, "LAST-MODIFIED:" + mod);
    if (e.dia_todo || !e.inicio) {
      L.push("DTSTART;VALUE=DATE:" + dia(e.data), "DTEND;VALUE=DATE:" + mais1(ult));
    } else {
      let fd = ult, ft = e.fim;
      if (!ft) { const m = Number(e.inicio.slice(0, 2)) * 60 + Number(e.inicio.slice(3)) + 120; ft = m >= 1440 ? "24:00" : pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
      if (ft === "24:00") { fd = mais1iso(fd); ft = "00:00"; } else if (!e.data_fim && ft < e.inicio) { fd = mais1iso(fd); }
      L.push("DTSTART;TZID=America/Sao_Paulo:" + dia(e.data) + "T" + hora(e.inicio), "DTEND;TZID=America/Sao_Paulo:" + dia(fd) + "T" + hora(ft));
    }
    const dn = DEPS[e.dep] || e.dep;
    L.push("SUMMARY:" + txt(e.titulo + " · " + dn));
    if (e.local) L.push("LOCATION:" + txt(e.local));
    L.push("DESCRIPTION:" + txt(dn + (e.obs ? "\n" + e.obs : "")), "CATEGORIES:" + txt(dn), "STATUS:CONFIRMED", "END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.map(dobra).join("\r\n") + "\r\n";
}

module.exports = async (req, res) => {
  const t = String((req.query && req.query.t) || "").replace(/\.ics$/i, "").toLowerCase();
  if (!/^[a-f0-9]{24,64}$/.test(t)) { res.status(404).setHeader("Content-Type", "text/plain; charset=utf-8"); return res.send("Link de calendário inválido."); }
  let dados;
  try {
    const r = await fetch(SUPABASE_URL + "/rest/v1/rpc/ag_feed", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token: t }),
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    dados = await r.json();
  } catch (err) {
    res.status(503).setHeader("Retry-After", "600");
    return res.send("Agenda temporariamente indisponível.");
  }
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", 'inline; filename="seara-viva.ics"');
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=300, stale-while-revalidate=600");
  if (!dados || !dados.ok) {
    // link desativado: devolve um calendário vazio, assim os eventos somem de quem assinou
    return res.status(200).send(ics("link desativado", [], []));
  }
  return res.status(200).send(ics(dados.nome, dados.deps, dados.eventos || []));
};
