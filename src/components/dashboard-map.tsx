"use client";
import { useState } from "react";
import { Minus, Plus, RotateCcw, MousePointer2 } from "lucide-react";
import paths from "@/lib/brazil-paths.json";
import { states, getState } from "@/lib/states";
import { MunicipalMap } from "./municipal-map";
import { useData } from "./dashboard-ui";
import { money } from "@/lib/finance";
import { perCapita, POPULATION } from "@/lib/population";
import type { MunicipalDataset } from "@/lib/municipal";

type TaxRanking = { records: { uf: string; value: number }[]; asOf: string; year: number };
const BANDS = 5;
const compact = (value: number) => money(Math.round(value / 100) * 100).replace(/,00$/, "");
// Faixas por quantis: cada cor reúne cerca de um quinto das UFs. Sem dado comparável, o mapa volta às cores das regiões.
function taxBands(ranking: TaxRanking | null) {
  const rows = ranking?.records.map(row => ({ uf: row.uf, value: perCapita(row.value, row.uf) })).filter((row): row is { uf: string; value: number } => row.value !== null) || [];
  if (rows.length !== 27) return null;
  const sorted = rows.map(row => row.value).sort((a, b) => a - b);
  const cuts = Array.from({ length: BANDS - 1 }, (_, i) => sorted[Math.floor(sorted.length * (i + 1) / BANDS)]);
  const band = (value: number) => cuts.filter(cut => value >= cut).length;
  return { byUf: new Map(rows.map(row => [row.uf, { value: row.value, band: band(row.value) }])), min: sorted[0], max: sorted[sorted.length - 1], cuts };
}
export function DashboardMap({ uf, onSelect, cityId, onCity, municipal, year, month }: { uf: string | null; year: number; month: string; onSelect: (uf: string | null) => void; cityId: string | null; onCity: (id: string | null) => void; municipal: { data: MunicipalDataset | null; loading: boolean; error: string | null; retry: () => void } }) {
  const [hover, setHover] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const focus = getState(uf || "");
  const ranking = useData<TaxRanking>(uf ? null : "/api/ranking-edge");
  const bands = taxBands(ranking.data);
  const selectedPath = paths.find(p => p.code === getState(uf || "")?.code);
  const centerX = selectedPath?.x ?? 300, centerY = selectedPath?.y ?? 270;
  if (uf) return <MunicipalMap key={uf} uf={uf} year={year} month={month} cityId={cityId} dataset={municipal.data} loading={municipal.loading} error={municipal.error} retry={municipal.retry} onState={onSelect} onCity={onCity} />;
  return <section className="dash-map" aria-label="Mapa do Brasil">
    <div className="map-context"><span className="dash-eyebrow">O BRASIL, ESTADO POR ESTADO</span><h1>{focus?.name || "Escolha um estado"}<span>.</span></h1><p>{focus ? `${focus.region} · ${focus.uf}` : bands ? "Cores: tributos arrecadados por habitante em cada estado." : "Cores: regiões do país. Clique para explorar."}</p></div>
    <div className="dash-map-canvas"><svg viewBox="35 0 520 530" aria-label="Selecione um estado no mapa interativo do Brasil"><defs><linearGradient id="map-green" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#00583e" /><stop offset="1" stopColor="#00c56e" /></linearGradient><linearGradient id="map-yellow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe32e" /><stop offset="1" stopColor="#f4ac00" /></linearGradient><linearGradient id="map-bright-green" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#12d777" /><stop offset="1" stopColor="#00a65d" /></linearGradient><linearGradient id="map-blue" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#034071" /><stop offset="1" stopColor="#0875ed" /></linearGradient></defs><g transform={`translate(${-centerX * (zoom - 1)} ${-centerY * (zoom - 1)}) scale(${zoom})`}>
      {paths.map(path => {
        const state = states.find(s => s.code === path.code)!;
        const active = hover === state.uf || uf === state.uf;
        const tax = bands?.byUf.get(state.uf);
        return <a key={state.uf} href={`#uf=${state.uf.toLowerCase()}`} aria-label={`Explorar ${state.name}`} aria-current={uf === state.uf ? "true" : undefined} onClick={event => { event.preventDefault(); onSelect(state.uf); setHover(null); }} onMouseEnter={() => setHover(state.uf)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(state.uf)} onBlur={() => setHover(null)} className={`dash-map-state ${active ? "selected" : ""} ${tax ? `tax-band-${tax.band}` : `region-${state.region}`}`}><title>{`${state.name} (${state.uf})${tax ? ` — cerca de ${compact(tax.value)} em tributos por habitante em ${ranking.data!.year}` : ""} — explorar receitas e representantes`}</title><path d={path.d} fillRule="evenodd" />{state.uf === "DF" && <circle cx={path.x} cy={path.y} r="7" />}<text x={path.x} y={path.y + (state.uf === "DF" ? -12 : 3)}>{state.uf}</text></a>;
      })}</g></svg></div>
    {bands ? <div className="map-legend" aria-label="Legenda do mapa"><span className="map-legend-title">Tributos por habitante · {ranking.data!.year}</span><div className="map-legend-scale" aria-hidden="true">{Array.from({ length: BANDS }, (_, i) => <i key={i} className={`tax-band-${i}`} />)}</div><div className="map-legend-range"><span>{compact(bands.min)}</span><span>{compact(bands.max)}</span></div><small>Estimativa ACSP/IBPT dos tributos das três esferas arrecadados no estado ÷ população {POPULATION.year} (IBGE). Estados com sedes de grandes empresas e órgãos federais concentram arrecadação: não mede quanto cada morador paga.</small></div>
      : <div className="map-legend" aria-label="Legenda do mapa"><span className="map-legend-title">{ranking.loading ? "Carregando tributos por habitante…" : "Cores indicam as regiões do país"}</span></div>}
    <div className="map-navigation"><div className="map-hint" aria-live="polite"><MousePointer2 size={13} /><span>{uf ? "Selecione outra UF para comparar" : "Clique em um estado para começar"}</span></div><div className="map-tools"><button onClick={() => setZoom(z => Math.min(2, z + .25))} disabled={zoom >= 2} aria-label="Ampliar mapa"><Plus size={16} /></button><button onClick={() => setZoom(z => Math.max(1, z - .25))} disabled={zoom <= 1} aria-label="Reduzir mapa"><Minus size={16} /></button><button onClick={() => { setZoom(1); onSelect(null); }} aria-label="Voltar à visão do Brasil"><RotateCcw size={15} /></button></div></div>
  </section>;
}
