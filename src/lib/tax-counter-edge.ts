import { getState, states } from "./states";
import { brazilDate } from "./finance";
import { REPORTING_YEAR } from "./reporting-period";
import { parseCounter, TAX_SOURCE, type CounterSample } from "./tax-counter-schema";

// Transporte usado pelas rotas Edge: verificação TLS da rede Edge, sem desativar HTTPS
// e sem depender da cadeia Sectigo adicionada manualmente ao Node.
export async function fetchCounterEdge(uf: string | null): Promise<CounterSample> {
  const state = uf ? getState(uf) : undefined;
  if (uf && !state) throw new Error("Estado inválido.");
  const path = state ? `/Contador/Estado?estado=${state.uf.toLowerCase()}&ano=${REPORTING_YEAR}` : "/Contador/Brasil";
  const response = await fetch(`${TAX_SOURCE}${path}`, {
    headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest", Referer: `${TAX_SOURCE}/widget/contador/${state?.uf.toLowerCase() || ""}` },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`O provedor do contador respondeu ${response.status}.`);
  return parseCounter(await response.json(), state?.uf || null);
}

/** Mesmo ranking de getStateTaxRanking, consultado pela rede Edge. */
export async function stateTaxRankingEdge() {
  if (brazilDate().year !== REPORTING_YEAR) throw new Error("O contador desta versão está limitado a 2026.");
  const samples: CounterSample[] = []; let index = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (index < states.length) { const state = states[index++]; samples.push(await fetchCounterEdge(state.uf)); } }));
  const asOf = Date.now();
  const ranked = samples.map(sample => {
    const age = asOf - Date.parse(sample.observedAt);
    if (age > 300000) throw new Error("Nem todos os estados possuem dados recentes comparáveis.");
    const state = getState(sample.uf!)!;
    return { uf: state.uf, name: state.name, value: sample.value + sample.increment * Math.max(0, age) / 1000 };
  }).sort((a, b) => b.value - a.value || a.uf.localeCompare(b.uf));
  return { records: ranked.map(item => ({ ...item, rank: 1 + ranked.filter(other => other.value > item.value).length })), asOf: new Date(asOf).toISOString(), year: brazilDate().year, source: TAX_SOURCE, metric: "Estimativa do volume total de tributos das três esferas arrecadados em cada território, alinhada ao mesmo instante. Não mede carga por habitante ou percentual do PIB." };
}
