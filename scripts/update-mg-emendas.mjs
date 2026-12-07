// Gera public/data/mg-emendas/{id da ALMG}.json a partir do Portal de Dados Abertos de Minas Gerais (SEGOV).
// Uso: node scripts/update-mg-emendas.mjs [ano] [arquivo-local.csv]
// Sem arquivo local, baixa o CSV oficial (~45 MB). Só entram indicações de autoria individual
// (classificação "PARLAMENTAR ESTADUAL"); blocos e bancadas ficam de fora por não terem autor único.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { parse } from "csv-parse/sync";

const DATASET = "https://dados.mg.gov.br/dataset/portal_emendas_estaduais";
const RESOURCE = "https://dados.mg.gov.br/dataset/715a1617-078b-4c07-8657-fe16894b62c2/resource/d85d9a92-dd8e-473d-bcb4-a4f3d13309b1/download/vw_sg_v2_ep_indic_recursos_tw.csv";
const ROSTER = "https://dadosabertos.almg.gov.br/ws/deputados/em_exercicio?formato=json";
const year = Number(process.argv[2] || new Date().getFullYear());
const local = process.argv[3];

const normal = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, " ").trim().toUpperCase();
const money = value => { const text = (value || "").trim(); if (!text) return 0; if (!/^-?\d+(,\d+)?$/.test(text)) throw new Error(`Valor fora do padrão: ${text}`); return Math.round(Number(text.replace(",", ".")) * 100) / 100; };
const text = value => (value || "").replace(/\s+/g, " ").trim() || null;
// Nomes de urna da SEGOV que diferem do nome parlamentar publicado pela ALMG.
const aliases = { "AMANDA CAROLINE TEIXEIRA DIAS": "AMANDA TEIXEIRA DIAS", "ANA CAROLINA PINTO CARAM GUIMARAES": "CAROL CARAM", "DR MAURICIO": "DOUTOR MAURICIO", "CELINHO DO SINTTROCEL": "CELINHO SINTROCEL", "TADEU MARTINS LEITE": "TADEU LEITE" };

const csv = local ? readFileSync(local, "utf8") : await (async () => { const response = await fetch(RESOURCE, { signal: AbortSignal.timeout(300000) }); if (!response.ok) throw new Error(`CSV oficial indisponível (HTTP ${response.status}).`); return response.text(); })();
const rows = parse(csv, { delimiter: ";", columns: true, bom: true, relax_quotes: true, relax_column_count: true, skip_empty_lines: true });
const roster = (await (await fetch(ROSTER)).json()).list;
if (!Array.isArray(roster) || roster.length < 70) throw new Error("Lista da ALMG incompatível.");
const byName = new Map(roster.map(row => [normal(row.nome), String(row.id)]));

const deputies = {}, unmatched = {};
let considered = 0;
for (const row of rows) {
  if (row.ano_exercicio !== String(year) || row.classificacao_resp_descricao !== "PARLAMENTAR ESTADUAL") continue;
  considered++;
  const key = normal(row.responsavel), id = byName.get(aliases[key] || key);
  if (!id) { unmatched[row.responsavel] = (unmatched[row.responsavel] || 0) + 1; continue; }
  const deputy = deputies[id] ||= { author: row.responsavel, items: [] };
  deputy.items.push({
    id: row.numero_indicacao, agency: text(row.uo_sigla), municipality: text(row.municipio), beneficiary: text(row.beneficiario_nome),
    area: text(row.funcao_descricao), object: text(row.descricao_indicacao) || text(row.acao_nome), type: text(row.tipo_indicacao),
    status: text(row.status_indicacao), stage: text(row.status_transparencia_descricao), instrument: text(row.instrumento_numero), published: text(row.data_publicacao),
    indicated: money(row.valor_indicacao), committed: money(row.valor_empenhado), liquidated: money(row.valor_liquidado), paid: money(row.valor_pago),
    // O mesmo arquivo traz a execução segundo o Armazém de Informações do SIAFI-MG; as duas séries divergem e são publicadas lado a lado.
    siafi: { committed: money(row.valor_empenhado_armazem), liquidated: money(row.valor_liquidado_armazem), paid: money(row.valor_pago_armazem) },
  });
}
for (const deputy of Object.values(deputies)) deputy.items.sort((a, b) => b.indicated - a.indicated || a.id.localeCompare(b.id));
const meta = { year, source: DATASET, resource: RESOURCE, publisher: "Secretaria de Estado de Governo de Minas Gerais (SEGOV)", generatedAt: new Date().toISOString().slice(0, 10), considered, unmatched };
const sum = (items, key, pick = item => item) => Math.round(items.reduce((total, item) => total + Math.round(pick(item)[key] * 100), 0)) / 100;
const folder = new URL("../public/data/mg-emendas/", import.meta.url);
rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true });
for (const [id, deputy] of Object.entries(deputies)) {
  const approved = deputy.items.filter(item => !/REPROVAD/i.test(item.status || ""));
  const totals = { count: deputy.items.length, rejected: deputy.items.length - approved.length, indicated: sum(approved, "indicated"), committed: sum(approved, "committed"), liquidated: sum(approved, "liquidated"), paid: sum(approved, "paid"), siafi: { committed: sum(approved, "committed", item => item.siafi), liquidated: sum(approved, "liquidated", item => item.siafi), paid: sum(approved, "paid", item => item.siafi) } };
  writeFileSync(new URL(`${id}.json`, folder), JSON.stringify({ meta, author: deputy.author, totals, items: deputy.items }));
}
writeFileSync(new URL("index.json", folder), JSON.stringify({ meta, deputies: Object.keys(deputies) }));
console.log(`${considered} indicações de ${year}; ${Object.keys(deputies).length} deputados em exercício; sem correspondência (fora do exercício ou nome divergente):`, unmatched);