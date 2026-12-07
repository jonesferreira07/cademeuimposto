"use client";
import { useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useData, Loading, Failure, Pager } from "./dashboard-ui";
import { money, months } from "@/lib/finance";
import { statePortals } from "@/lib/state-portals";
import type { StatePerson } from "@/lib/state-representatives";
import { formatCnpj } from "@/lib/company-format";
const taxId = (value: string) => /^\d{14}$/.test(value) ? formatCnpj(value) : value;
import type { AlmgContactResult, AlmgIndemnityResult } from "@/lib/almg";

// Fontes por UF publicadas no cadastro (links oficiais; nenhum valor é deduzido delas).
export type StateSources = { assembly?: { verba?: string; subsidio?: string; deputados?: string; lista?: string }; government?: string } | null;
const validEmail = (value: string) => /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(value);
const brDate = (iso?: string | null) => iso ? iso.split("-").reverse().join("/") : "Data não informada";
const isMgDeputy = (person: StatePerson) => person.uf === "MG" && person.role === "assembly" && !!person.officialId;

function Unavailable({ what, link, label }: { what: string; link: string; label: string }) {
  return <div><p className="data-notice">{what}</p><div className="civic-links"><a href={link} target="_blank" rel="noreferrer">{label} ↗</a></div><p className="context-note">Ausência de dado neste painel não significa que não houve gasto. Consulte a fonte oficial.</p></div>;
}

export function StateIndemnity({ person, year, month, sources }: { person: StatePerson; year: number; month: string; sources: StateSources }) {
  if (!isMgDeputy(person)) return <Unavailable what={`A verba indenizatória (ou cota parlamentar) da assembleia de ${person.uf} ainda não está integrada ao painel. Por enquanto, só Minas Gerais tem a consulta direta, documento por documento.`} link={sources?.assembly?.verba || statePortals[person.uf].assembly} label={sources?.assembly?.verba ? "Verba indenizatória no portal oficial" : "Portal da assembleia"} />;
  return <MgIndemnity id={person.officialId!} year={year} month={month} />;
}
function MgIndemnity({ id, year, month }: { id: string; year: number; month: string }) {
  const result = useData<AlmgIndemnityResult>(`/api/almg/${id}/verba?year=${year}&month=${month}`), data = result.data;
  const [page, setPage] = useState(0), [categoryPage, setCategoryPage] = useState(0), [supplierPage, setSupplierPage] = useState(0);
  return result.loading ? <Loading text="Consultando a verba indenizatória mês a mês na ALMG…" /> : result.error ? <Failure message={result.error} retry={result.retry} /> : data && <div>
    <div className="expense-total"><span>Verba indenizatória · {data.period.label}</span><strong>{data.total === null ? "Sem registros no período" : money(data.total)}</strong><small>{data.total === null ? "A ALMG não publicou reembolsos para este período. Sem registros não significa gasto zero: a prestação de contas pode sair com atraso." : `${data.documents.length} documentos · valores reembolsados pela ALMG. Não é salário: são despesas do mandato ressarcidas.`}</small></div>
    {!!data.monthsWithData.length && !!data.monthsWithoutData.length && <p className="data-notice">Cobertura parcial: há registros em {data.monthsWithData.map(m => months[m - 1]).join(", ")}; sem registro publicado em {data.monthsWithoutData.map(m => months[m - 1]).join(", ")}.</p>}
    {!!data.categories.length && <details className="method-details"><summary>Como gastou · categorias</summary>{data.categories.slice(categoryPage * 3, categoryPage * 3 + 3).map(row => <div key={row.name} className="quota-group"><span>{row.name}</span><strong>{money(row.value)}</strong></div>)}{data.categories.length > 3 && <Pager page={categoryPage} total={Math.ceil(data.categories.length / 3)} onPage={setCategoryPage} />}</details>}
    {!!data.suppliers.length && <details className="method-details"><summary>Com quem gastou · fornecedores</summary>{data.suppliers.slice(supplierPage * 3, supplierPage * 3 + 3).map(row => <div key={row.name} className="quota-group"><span>{row.name}</span><strong>{money(row.value)}</strong></div>)}{data.suppliers.length > 3 && <Pager page={supplierPage} total={Math.ceil(data.suppliers.length / 3)} onPage={setSupplierPage} />}<p>Nome e CPF/CNPJ do emitente como publicados pela ALMG.</p></details>}
    {data.documents.slice(page, page + 1).map(row => <article className="expense-row" key={`${page}-${row.id}`}><div className="expense-row-top"><span>{brDate(row.date)}</span><strong>{money(row.reimbursed)}</strong></div><h4>{row.category}</h4><p>{row.supplier}{row.taxId ? ` · ${taxId(row.taxId)}` : ""}</p><div className="expense-meta"><span>{row.document || "Documento"} · competência {String(row.month).padStart(2, "0")}/{year}{row.spent !== null && Math.round(row.spent * 100) !== Math.round(row.reimbursed * 100) ? <><br />Valor do documento: {money(row.spent)} · reembolsado: {money(row.reimbursed)}</> : null}</span></div></article>)}{data.documents.length > 1 && <Pager page={page} total={data.documents.length} onPage={setPage} />}
    <div className="panel-source"><a href={data.source} target="_blank" rel="noreferrer">ALMG · verba indenizatória oficial ↗</a><span>Consulta direta à API de dados abertos da ALMG. Data de emissão não é a data do reembolso. Não inclui salário, assessores nem estrutura do gabinete.</span></div>
  </div>;
}

type Stages = { committed: number; liquidated: number; paid: number };
type MgAmendments = { meta: { year: number; source: string; resource: string; publisher: string; generatedAt: string }; author: string; totals: { count: number; rejected: number; indicated: number; committed: number; liquidated: number; paid: number; siafi: Stages }; items: { id: string; agency: string | null; municipality: string | null; beneficiary: string | null; area: string | null; object: string | null; type: string | null; status: string | null; stage: string | null; instrument: string | null; published: string | null; indicated: number; committed: number; liquidated: number; paid: number; siafi: Stages }[] };
export function StateAmendments({ person }: { person: StatePerson }) {
  if (!isMgDeputy(person)) return <Unavailable what={`As emendas parlamentares estaduais de ${person.uf} ainda não estão integradas ao painel. Por enquanto, só Minas Gerais tem a consulta por autor.`} link={statePortals[person.uf].assembly} label="Portal da assembleia" />;
  return <MgAmendmentPanel id={person.officialId!} />;
}
function MgAmendmentPanel({ id }: { id: string }) {
  const result = useData<MgAmendments>(`/data/mg-emendas/${id}.json`), data = result.data;
  const [page, setPage] = useState(0);
  if (result.error) return <Unavailable what="Não encontramos indicações de emendas individuais deste deputado no arquivo do Governo de Minas para este ano. Emendas de bloco e de bancada não têm autor único e não entram aqui." link="https://dados.mg.gov.br/dataset/portal_emendas_estaduais" label="Portal de emendas estaduais · dados abertos" />;
  const item = data?.items[page];
  return result.loading ? <Loading text="Lendo as emendas estaduais de Minas Gerais…" /> : data && <div className="amendment-panel">
    <p className="context-note">Emendas individuais de {data.meta.year} indicadas por este deputado, segundo o Governo de Minas. Execução acumulada; o filtro de mês não se aplica. Recursos públicos destinados por emenda, não são renda do parlamentar.</p>
    <dl className="amendment-totals"><div><dt>Indicado · aprovado ou em análise</dt><dd>{money(data.totals.indicated)}</dd></div><div><dt>Empenhado · reservado</dt><dd>{money(data.totals.committed)}</dd></div><div><dt>Liquidado · direito reconhecido</dt><dd>{money(data.totals.liquidated)}</dd></div><div><dt>Pago · controle de emendas</dt><dd>{money(data.totals.paid)}</dd></div><div><dt>Pago · SIAFI-MG (Armazém)</dt><dd>{money(data.totals.siafi.paid)}</dd></div></dl>
    <details className="method-details"><summary>Por que há dois valores pagos?</summary><p>O arquivo oficial traz duas séries de execução: a do sistema de controle de emendas e a do Armazém de Informações do SIAFI-MG (contabilidade do estado). Elas nem sempre coincidem: uma pode estar atualizada antes da outra. Publicamos as duas, sem escolher.</p><p>SIAFI-MG: empenhado {money(data.totals.siafi.committed)} · liquidado {money(data.totals.siafi.liquidated)} · pago {money(data.totals.siafi.paid)}.</p></details>
    <p className="context-note">{data.totals.count} indicações{data.totals.rejected ? `, ${data.totals.rejected} reprovadas pelo órgão (fora dos totais)` : ""}. Etapas não se somam: o mesmo recurso passa por empenho, liquidação e pagamento.</p>
    {item && <article className="amendment-record"><span className="dash-eyebrow">INDICAÇÃO {item.id}</span><h4>{item.area || "Área não informada"} · {item.municipality || "Município não informado"}</h4><p><b>Quem recebe:</b> {item.beneficiary || "Não informado"}</p><p><b>Para quê:</b> {item.object || "Não informado"}</p><p><b>Situação:</b> {item.status || "Não informada"}{item.stage ? ` · ${item.stage}` : ""}</p><details className="method-details"><summary>Valores e instrumento desta indicação</summary><p>Indicado: {money(item.indicated)}<br />Controle de emendas · empenhado {money(item.committed)} · liquidado {money(item.liquidated)} · pago {money(item.paid)}<br />SIAFI-MG (Armazém) · empenhado {money(item.siafi.committed)} · liquidado {money(item.siafi.liquidated)} · pago {money(item.siafi.paid)}</p><p><b>Órgão:</b> {item.agency || "Não informado"}<br /><b>Tipo:</b> {item.type || "Não informado"}<br /><b>Instrumento:</b> {item.instrument || "Não informado"}{item.published ? ` · publicado em ${item.published}` : ""}</p></details></article>}
    <Pager page={page} total={data.items.length} onPage={setPage} />
    <div className="panel-source"><a href={data.meta.source} target="_blank" rel="noreferrer">{data.meta.publisher} · dados abertos ↗</a><span>Arquivo oficial lido em {brDate(data.meta.generatedAt)}. Autor identificado pelo nome publicado pela SEGOV ({data.author}). Para fiscalizar a entrega, consulte também o portal do município ou entidade que recebeu o recurso.</span></div>
  </div>;
}

export function StateContact({ person, role, sources }: { person: StatePerson; role: "government" | "assembly"; sources: StateSources }) {
  const portal = role === "government" ? statePortals[person.uf].government : statePortals[person.uf].assembly;
  const fallback = <div className="civic-links">{person.profile && <a href={person.profile} target="_blank" rel="noreferrer">{role === "government" ? "Consulta oficial do cargo" : "Perfil oficial"} ↗</a>}<a href={portal} target="_blank" rel="noreferrer">{role === "government" ? "Portal do governo do estado" : "Portal da assembleia"} · canais de contato ↗</a>{role === "government" && sources?.government && sources.government !== person.profile && <a href={sources.government} target="_blank" rel="noreferrer">Transparência · folha do estado ↗</a>}</div>;
  if (!isMgDeputy(person)) return <><p className="context-note">Os contatos diretos (e-mail, telefone, gabinete) estão nos canais oficiais abaixo. {role === "government" ? "Para pedidos de informação ao governo, use o e-SIC ou a ouvidoria do estado, disponíveis no portal." : "A assembleia também tem ouvidoria e serviço de informação ao cidadão (e-SIC)."}</p>{fallback}</>;
  return <MgContact id={person.officialId!} fallback={fallback} />;
}
function MgContact({ id, fallback }: { id: string; fallback: ReactNode }) {
  const result = useData<AlmgContactResult>(`/api/almg/${id}/contato`), data = result.data;
  if (result.error) return <><p className="data-notice">Não conseguimos consultar o contato na ALMG agora.</p>{fallback}</>;
  return result.loading ? <Loading text="Consultando os canais oficiais na ALMG…" /> : data && <div>
    <p className="context-note">Canais publicados pela ALMG{data.civilName ? ` · nome civil: ${data.civilName}` : ""}.</p>
    <div className="civic-links">{data.emails.filter(validEmail).map(email => <a key={email} href={`mailto:${email}`}>{email} <ExternalLink size={12} /></a>)}{data.social.map(row => <a key={row.url} href={row.url} target="_blank" rel="noreferrer">{row.name} ↗</a>)}<a href={data.profile} target="_blank" rel="noreferrer">Perfil na ALMG ↗</a></div>
    {data.addresses.map((row, i) => <div className="quota-group" key={i}><span>{row.label}<br /><small>{row.text}</small></span><strong>{row.phones.join(" · ") || "Telefone não informado"}</strong></div>)}
    <div className="panel-source"><a href={data.source} target="_blank" rel="noreferrer">ALMG · dados abertos ↗</a><span>A mensagem só é enviada por você, no canal escolhido.</span></div>
  </div>;
}

export function StateAccountability({ person, role, year, month, sources }: { person: StatePerson; role: "government" | "assembly"; year: number; month: string; sources: StateSources }) {
  const [copied, setCopied] = useState(false);
  const period = month === "all" ? String(year) : `${month.padStart(2, "0")}/${year}`;
  const title = role === "government" ? "Governador(a)" : person.uf === "DF" ? "Deputado(a) distrital" : "Deputado(a) estadual";
  const portal = role === "government" ? statePortals[person.uf].government : statePortals[person.uf].assembly;
  const questions = role === "government"
    ? [`Qual foi a remuneração bruta e líquida recebida em ${period}, com cada rubrica (subsídio, 13º, férias, jetons e abate-teto)?`, "Quais são as despesas do gabinete do governador e da residência oficial, e onde estão publicados os contratos e pagamentos?", "Quais metas do plano de governo foram cumpridas, com indicadores, prazos e orçamento executado?", "Onde estão publicados os relatórios de execução orçamentária e as transferências aos municípios?"]
    : [`Qual foi a remuneração bruta recebida em ${period} (subsídio e demais verbas), conforme a folha da assembleia?`, `Quais despesas foram ressarcidas pela verba indenizatória (ou cota) em ${period}, com fornecedores, notas e finalidade pública?`, `Para cada emenda parlamentar de ${year}: quem recebeu, quanto, em que etapa está (empenho, liquidação, pagamento) e qual a entrega prevista?`, "Quantos assessores o gabinete tem, com que cargos e remuneração, e onde isso está publicado?"];
  const text = `Solicitação de esclarecimentos — ${person.name}${person.party ? ` (${person.party}/${person.uf})` : ` (${person.uf})`} · ${title}\n\nCom base na Lei de Acesso à Informação (Lei 12.527/2011), solicito:\n\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}\n\nFontes consultadas:\n${[person.profile, portal, role === "assembly" ? sources?.assembly?.verba : sources?.government].filter(Boolean).join("\n")}\n\nAguardo as respostas e os links dos documentos públicos.`;
  async function copy() { const value = (document.getElementById("state-civic-draft") as HTMLTextAreaElement | null)?.value || text; try { await navigator.clipboard.writeText(value); setCopied(true); } catch { setCopied(false); } }
  return <div className="accountability-panel"><h4>Transforme a consulta em cobrança</h4><p className="context-note">Perguntas objetivas, com base na Lei de Acesso à Informação. Edite à vontade antes de enviar.</p><label htmlFor="state-civic-draft">Roteiro de perguntas · edite e copie</label><textarea id="state-civic-draft" defaultValue={text} rows={9} onChange={() => setCopied(false)} /><button className="civic-copy" onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Perguntas copiadas" : "Copiar perguntas"}</button><div className="civic-links">{person.profile && <a href={person.profile} target="_blank" rel="noreferrer">{role === "government" ? "Consulta oficial do cargo" : "Perfil oficial"} ↗</a>}<a href={portal} target="_blank" rel="noreferrer">{role === "government" ? "Governo do estado · ouvidoria e e-SIC" : "Assembleia · ouvidoria e e-SIC"} ↗</a></div><p className="context-note">Envie pelo e-SIC ou ouvidoria (pedido formal, com prazo legal de resposta de 20 dias, prorrogável por mais 10) ou pelos canais da aba Contato. A mensagem só é enviada por você. Não publicamos acusações a partir de dados incompletos.</p></div>;
}
