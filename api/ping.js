// Chamado uma vez por dia pela Vercel (cron) para o Supabase grátis não pausar por inatividade.
const SUPABASE_URL = "https://xgzkkhhiaitrymronpfr.supabase.co";
const SUPABASE_KEY = "sb_publishable_eDRBWzYJrhYUNqHkQmtxdw_EY5eqBdh";

module.exports = async (req, res) => {
  try {
    const r = await fetch(SUPABASE_URL + "/rest/v1/rpc/ag_ping", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: "{}",
    });
    const corpo = await r.text();
    res.status(r.ok ? 200 : 502).send(corpo);
  } catch (err) {
    res.status(502).send("falhou");
  }
};
