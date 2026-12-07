import { mapLimited, selectionWindow } from "./official-source";

// Assembleia Legislativa de Minas Gerais · API de dados abertos (consulta direta, sem base intermediária).
const WS = "https://dadosabertos.almg.gov.br/ws";
export const ALMG_VERBA_PAGE = "https://www.almg.gov.br/transparencia/prestacao-de-contas/deputados/verba-indenizatoria/";
export const ALMG_REMUNERATION_PAGE = "https://www.almg.gov.br/transparencia/prestacao-de-contas/deputados/remuneracao-dos-deputados-e-custeio/";

export function almgId(value: string) {
  if (!/^\d{1,7}$/.test(value)) throw new Error("Identificador da ALMG inválido.");
  return value;
}
async function almgJson(path: string): Promise<unknown> {
  const response = await fetch(`${WS}${path}${path.includes("?") ? "&" : "?"}formato=json`, { headers: { Accept: "application/json" }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(20000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`ALMG indisponível (HTTP ${response.status}).`);
  return response.json();
}
const list = <T,>(value: T | T[] | null | undefined): T[] => value == null ? [] : Array.isArray(value) ? value : [value];
const date = (value: unknown) => typeof value === "string" ? value.slice(0, 10) : value && typeof value === "object" && typeof (value as { $?: unknown }).$ === "string" ? ((value as { $: string }).$).slice(0, 10) : null;
const cents = (value: unknown) => { const number = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(",", ".")) : NaN; if (!Number.isFinite(number)) throw new Error("Valor incompatível na API da ALMG."); return Math.round(number * 100); };
const clean = (value: unknown) => typeof value === "string" ? value.replace(/\s+/g, " ").trim() || null : null;

type RawDoc = { id?: number | string; valorReembolsado?: unknown; valorDespesa?: unknown; dataEmissao?: unknown; cpfCnpj?: string; nomeEmitente?: string; descDocumento?: string; descTipoDespesa?: string };
type RawGroup = { dataReferencia?: unknown; descTipoDespesa?: string; valor?: unknown; listaDetalheVerba?: RawDoc | RawDoc[] };
export type AlmgDocument = { id: string; month: number; date: string | null; category: string; supplier: string; document: string | null; taxId: string | null; reimbursed: number; spent: number | null };

export async function almgIndemnity(idValue: string, year: number, month?: number) {
  const id = almgId(idValue), period = selectionWindow(year, month);
  const monthly = await mapLimited(period.months, 4, async m => {
    const data = await almgJson(`/prestacao_contas/verbas_indenizatorias/deputados/${id}/${year}/${m}`) as { list?: RawGroup | RawGroup[] } | null;
    const groups = list(data?.list);
    if (!groups.length) return { month: m, total: null as number | null, groups: [], documents: [] as AlmgDocument[] };
    const documents = groups.flatMap(group => list(group.listaDetalheVerba).map(doc => ({ id: String(doc.id ?? ""), month: m, date: date(doc.dataEmissao), category: clean(doc.descTipoDespesa) || clean(group.descTipoDespesa) || "Categoria não informada", supplier: clean(doc.nomeEmitente) || "Emitente não informado", document: clean(doc.descDocumento), taxId: clean(doc.cpfCnpj), reimbursed: cents(doc.valorReembolsado) / 100, spent: doc.valorDespesa == null ? null : cents(doc.valorDespesa) / 100 })));
    return { month: m, total: groups.reduce((sum, group) => sum + cents(group.valor), 0) / 100, groups: groups.map(group => ({ name: clean(group.descTipoDespesa) || "Categoria não informada", value: cents(group.valor) / 100 })), documents };
  });
  const published = monthly.filter(row => row.total !== null);
  const tally = (pairs: { name: string; value: number }[]) => [...pairs.reduce((map, row) => map.set(row.name, (map.get(row.name) || 0) + Math.round(row.value * 100)), new Map<string, number>())].map(([name, value]) => ({ name, value: value / 100 })).sort((a, b) => b.value - a.value);
  const documents = published.flatMap(row => row.documents).sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.reimbursed - a.reimbursed);
  return {
    period, total: published.length ? published.reduce((sum, row) => sum + Math.round(row.total! * 100), 0) / 100 : null,
    monthsWithData: published.map(row => row.month), monthsWithoutData: monthly.filter(row => row.total === null).map(row => row.month),
    categories: tally(published.flatMap(row => row.groups)), suppliers: tally(documents.map(doc => ({ name: doc.taxId ? `${doc.supplier} · ${doc.taxId.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")}` : doc.supplier, value: doc.reimbursed }))),
    documents, source: ALMG_VERBA_PAGE, api: `${WS}/prestacao_contas/verbas_indenizatorias/deputados/${id}/${year}/{mês}?formato=json`,
  };
}
export type AlmgIndemnityResult = Awaited<ReturnType<typeof almgIndemnity>>;

type RawContact = { deputado?: { nome?: string; nomeServidor?: string; partido?: string; emails?: { endereco?: string } | { endereco?: string }[]; redesSociais?: unknown; enderecos?: unknown } };
export async function almgContact(idValue: string) {
  const id = almgId(idValue);
  const data = await almgJson(`/deputados/${id}`) as RawContact | null;
  const deputy = data?.deputado;
  if (!deputy) throw new Error("Deputado não encontrado na ALMG.");
  const emails = [...new Set(list(deputy.emails).map(row => clean(row.endereco)).filter((v): v is string => !!v).map(v => v.includes("@") ? v : `${v}@almg.gov.br`).filter(v => /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(v)))];
  const social = list(deputy.redesSociais as { redeSocial?: { nome?: string }; url?: string }[]).map(row => ({ name: clean(row.redeSocial?.nome) || "Rede social", url: clean(row.url) })).filter((row): row is { name: string; url: string } => !!row.url && /^https?:\/\//i.test(row.url));
  const addresses = list(deputy.enderecos as { descTipo?: string; logradouro?: string; numero?: string; complemento?: string; bairro?: string; cep?: string; municipio?: { nome?: string; uf?: string }; telefones?: unknown }[]).map(row => ({
    label: clean(row.descTipo) || "Endereço",
    text: [[clean(row.logradouro), clean(row.numero)].filter(Boolean).join(", "), clean(row.complemento), clean(row.bairro), [clean(row.municipio?.nome), clean(row.municipio?.uf)].filter(Boolean).join("/"), row.cep ? `CEP ${row.cep}` : null].filter(Boolean).join(" · "),
    phones: list(row.telefones as { ddd?: string; numero?: string; fax?: string }[]).filter(phone => phone.fax !== "S" && phone.numero).map(phone => `(${phone.ddd || "31"}) ${String(phone.numero).replace(/^(\d{4,5})(\d{4})$/, "$1-$2")}`),
  }));
  return { name: clean(deputy.nome), civilName: clean(deputy.nomeServidor), emails, social, addresses, profile: `https://www.almg.gov.br/deputados/${id}/`, source: `${WS}/deputados/${id}?formato=json` };
}
export type AlmgContactResult = Awaited<ReturnType<typeof almgContact>>;
