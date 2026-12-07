// Gera src/data/state-population.json com a população residente estimada pelo IBGE (tabela 6579).
// Uso: node scripts/update-state-population.mjs [ano]
import { writeFileSync } from "node:fs";
const year = Number(process.argv[2] || 2025);
const api = `https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/${year}/variaveis/9324?localidades=N3[all]|N1[all]`;
const response = await fetch(api);
if (!response.ok) throw new Error(`IBGE indisponível (HTTP ${response.status}).`);
const series = (await response.json())[0].resultados[0].series;
const states = {}; let brazil = null;
for (const row of series) {
  const value = Number(row.serie[String(year)]);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`População inválida: ${row.localidade.nome}`);
  if (row.localidade.nivel.id === "N1") brazil = value; else states[row.localidade.id] = value;
}
if (!brazil || Object.keys(states).length !== 27) throw new Error("Cobertura incompleta do IBGE.");
writeFileSync(new URL("../src/data/state-population.json", import.meta.url), JSON.stringify({ year, publisher: "IBGE · Estimativas da População", source: "https://www.ibge.gov.br/estatisticas/sociais/populacao/9103-estimativas-de-populacao.html", dataSource: api, verifiedAt: new Date().toISOString().slice(0, 10), brazil, states }, null, 1));
console.log(`Brasil ${brazil}; ${Object.keys(states).length} UFs.`);
