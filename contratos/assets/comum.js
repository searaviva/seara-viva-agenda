// Configuração e utilidades compartilhadas
window.CT_CFG = {
  url: "https://xgzkkhhiaitrymronpfr.supabase.co",
  key: "sb_publishable_eDRBWzYJrhYUNqHkQmtxdw_EY5eqBdh",
};
window.sb = supabase.createClient(CT_CFG.url, CT_CFG.key, { auth: { persistSession: true, detectSessionInUrl: true, flowType: "implicit" } });

window.U = {
  $: (s, r = document) => r.querySelector(s),
  $$: (s, r = document) => Array.from(r.querySelectorAll(s)),
  toast(msg, ms = 2600) {
    const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  },
  digitos: (s) => String(s || "").replace(/\D/g, ""),
  cpfValido(c) {
    const d = String(c || "").replace(/\D/g, "");
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    let s = 0; for (let i = 0; i < 9; i++) s += +d[i] * (10 - i);
    let r = (s * 10) % 11; if (r === 10) r = 0; if (r !== +d[9]) return false;
    s = 0; for (let i = 0; i < 10; i++) s += +d[i] * (11 - i);
    r = (s * 10) % 11; if (r === 10) r = 0; return r === +d[10];
  },
  mascaraCPF(v) { const d = U.digitos(v).slice(0, 11); return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2"); },
  mascaraTel(v) { const d = U.digitos(v).slice(0, 11); if (d.length <= 10) return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2"); return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2"); },
  mascaraCEP(v) { const d = U.digitos(v).slice(0, 8); return d.replace(/(\d{5})(\d)/, "$1-$2"); },
  emailValido: (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || "").trim()),
  idade(iso) { if (!iso) return 0; const n = new Date(iso + "T12:00:00"), h = new Date(); let a = h.getFullYear() - n.getFullYear(); const m = h.getMonth() - n.getMonth(); if (m < 0 || (m === 0 && h.getDate() < n.getDate())) a--; return a; },
  erroMsg(e) {
    const m = String((e && (e.message || e.error_description)) || e || "");
    const mapa = {
      LINK_INVALIDO: "Este link não é válido. Confira se copiou o endereço completo ou peça um novo link à organização.",
      CANCELADO: "Esta inscrição foi cancelada. Fale com a organização do encontro.",
      TRAVADO: "Os dados já foram enviados e estão travados para assinatura.",
      NAO_LIBERADO: "O contrato ainda não foi liberado pela organização. Tente de novo mais tarde.",
      CPF_NAO_CONFERE: "O CPF digitado não confere com o CPF informado na ficha.",
      DOCUMENTO_ALTERADO: "O contrato mudou desde que a página foi aberta. Recarregue a página.",
      ASSINATURA_INVALIDA: "A assinatura ficou pequena demais. Assine de novo, ocupando melhor o quadro.",
      FORA_DE_ETAPA: "O contrato não está na etapa de assinatura. Recarregue a página.",
      SEM_PERMISSAO: "Você não tem permissão para esta ação.",
    };
    for (const k in mapa) if (m.includes(k)) return mapa[k];
    if (/Failed to fetch|NetworkError/i.test(m)) return "Sem conexão com a internet. Verifique e tente de novo.";
    return "Algo deu errado: " + m;
  },
};

// Quadro de assinatura com o dedo ou o mouse
window.PadAssinatura = function (box) {
  const cv = box.querySelector("canvas"), ph = box.querySelector(".ph");
  const ctx = cv.getContext("2d"); let desenhando = false, ult = null, pontos = 0;
  function ajustar() {
    const r = cv.getBoundingClientRect(), dpr = Math.max(1, window.devicePixelRatio || 1);
    const img = pontos ? cv.toDataURL() : null;
    cv.width = r.width * dpr; cv.height = r.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#1B2A4A";
    if (img) { const i = new Image(); i.onload = () => ctx.drawImage(i, 0, 0, r.width, r.height); i.src = img; }
  }
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.addEventListener("pointerdown", (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); desenhando = true; ult = pos(e); if (ph) ph.style.display = "none"; });
  cv.addEventListener("pointermove", (e) => { if (!desenhando) return; e.preventDefault(); const p = pos(e); ctx.beginPath(); ctx.moveTo(ult.x, ult.y); ctx.lineTo(p.x, p.y); ctx.stroke(); pontos += Math.hypot(p.x - ult.x, p.y - ult.y); ult = p; });
  ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => cv.addEventListener(ev, () => (desenhando = false)));
  window.addEventListener("resize", ajustar);
  setTimeout(ajustar, 30);
  return {
    limpar() { ctx.clearRect(0, 0, cv.width, cv.height); pontos = 0; if (ph) ph.style.display = ""; },
    vazio: () => pontos < 60,
    // recorta o espaço em branco e devolve PNG
    png() {
      const w = cv.width, h = cv.height, d = ctx.getImageData(0, 0, w, h).data;
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const m = 12; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w, x1 + m); y1 = Math.min(h, y1 + m);
      const o = document.createElement("canvas"); const esc = Math.min(1, 600 / (x1 - x0));
      o.width = Math.max(1, (x1 - x0) * esc); o.height = Math.max(1, (y1 - y0) * esc);
      o.getContext("2d").drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, o.width, o.height);
      return o.toDataURL("image/png");
    },
  };
};
