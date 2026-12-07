import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync, existsSync } from "node:fs";
vi.mock("../src/lib/state-payroll-official", () => ({ officialGovernorPayments: vi.fn().mockResolvedValue([]) }));
import { stateRepresentatives } from "../src/lib/state-representatives";
import { parseOfficialRoster } from "../src/lib/state-rosters";
import { normalizePublicName } from "../src/lib/official-source";
import payroll from "../src/data/state-payroll.json";
import people from "../src/data/state-people.json";
afterEach(() => vi.useRealTimers());
describe("Folhas estaduais com período e procedência", () => {
  it("filtra setembro sem substituir o mês por acumulado ou salário legal", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-10-27T12:00:00Z"));
    const result = await stateRepresentatives("MA", "government", 2026, 9), governor = result.records[0];
    expect(governor.name).toContain("Brandão");
    expect(governor.paymentTotal).toBeNull(); expect(governor.paymentStatus).toBe("pending");
    expect(governor.availableMonths).toEqual([]);
    expect(governor.payments.every(row => row.year === 2026 && row.month === 9 && row.origin === "official")).toBe(true);
    const october = (await stateRepresentatives("MA", "government", 2026, 10)).records[0];
    expect(october.paymentTotal).toBeNull(); expect(october.payments).toEqual([]);
    expect(october.daily).toBeNull(); expect(october.completePeriod).toBe(false);
  });
  it("explicita a cobertura sem expor identificadores pessoais", async () => {
    const result = await stateRepresentatives(null, "government", 2026, 9);
    expect(result.records).toHaveLength(27);
    expect(result.coverage).toEqual({ states: 27, governorPayrollStates: 24, assemblyPayrollStates: 10 });
    expect(JSON.stringify(result.records)).not.toMatch(/cpf|matricula|matrícula/i);
    expect(result.records.filter(row => row.paymentTotal !== null).every(row => row.payments.every(payment => payment.origin === "official"))).toBe(true);
  });
  it("mantém créditos brutos em centavos e nomes exatos na base importada", () => {
    expect(payroll.records.every(row => row.year === 2026)).toBe(true);
    expect(payroll.records.every(row => Math.abs(row.amount * 100 - Math.round(row.amount * 100)) < 0.001)).toBe(true);
    expect(payroll.records.every(row => row.nameKey === normalizePublicName(row.name))).toBe(true);
    expect(new Set(people.people.map(person => person.uf)).size).toBe(27);
    expect(JSON.stringify(payroll)).not.toMatch(/cpf|cnpj|matrícula|matricula/i);
  });
  it("recusa UF inexistente", async () => { await expect(stateRepresentatives("XX", "government", 2026, 9)).rejects.toThrow("inválido"); });
});
describe("Listas estaduais oficiais", () => {
  const five = (card: (i: number) => string) => [0, 1, 2, 3, 4].map(card).join("");
  it("lê o partido no formato atual de BA, PE, SC, DF e GO", () => {
    const ba = parseOfficialRoster("BA", `<ul>${five(i => `<div class="col-md-3"><li><a href="/deputados/deputado-estadual/${i}"><img src="/f${i}.jpg"/></a></li><div class="campo-dados"><div class="deputado-nome"><a href="/deputados/deputado-estadual/${i}"><span>${i ? `Nome ${i}` : "Zó"}</span></a></div><div class="partido-nome">PCdoB</div></div></div>`)}</ul>`, "https://www.al.ba.gov.br/deputados/deputados-estaduais");
    expect(ba.map(row => row.name)).toContain("Zó"); expect(ba.every(row => row.party === "PCdoB")).toBe(true);
    const pe = parseOfficialRoster("PE", five(i => `<a href="/parlamentar/p${i}" class="parlamentares-list-a"><figure><img src="/p${i}.webp"></figure><div class="text"><h2 class="title parlamentares-nome">Parlamentar ${i}</h2><span class="subtitle parlamentares-partido">União</span></div></a>`), "https://www.alepe.pe.gov.br/parlamentares/");
    expect(pe.every(row => row.party === "UNIÃO")).toBe(true);
    const sc = parseOfficialRoster("SC", five(i => `<a href="https://www.alesc.sc.gov.br/deputado/d${i}/"><img src="/d${i}.jpg"><h3 class="lab-title-news">Deputado ${i}</h3><span class="lab-button">Novo</span></a>`), "https://www.alesc.sc.gov.br/deputados/");
    expect(sc.every(row => row.party === "NOVO")).toBe(true);
    const df = parseOfficialRoster("DF", `<ul>${five(i => `<li class="grid-legislatura__item"><a class="grid-legislatura__link" href="/d${i}?legislatura=9"><img src="/f${i}.jpg"/><span class="grid-legislatura__nome">Distrital ${i}</span></a><span class="grid-legislatura__partido">Partido dos Trabalhadores (PT)</span></li>`)}</ul>`, "https://www.cl.df.gov.br/deputados-2023-2026");
    expect(df.every(row => row.party === "PT" && row.profile.startsWith("https://www.cl.df.gov.br/"))).toBe(true);
    const go = parseOfficialRoster("GO", `<table>${five(i => `<tr><td><a href="/deputados/perfil/${800 + i}">Goiano ${i}</a></td><td>UNIÃO BRASIL (UB)</td></tr>`)}</table>`, "https://portal.al.go.leg.br/deputados/em-exercicio");
    expect(go.every(row => row.party === "UNIÃO")).toBe(true); expect(go[0].officialId).toBe("800");
  });
  it("exclui licenciados e quem saiu em MA e SE", () => {
    const card = (name: string) => `<div class="news-card"><img src="/x.jpg"><h3><a href="https://www.al.ma.leg.br/sitealema/deputado/${name.replaceAll(" ", "-")}/">${name}</a></h3><p class="news-card-chapeu">MDB</p></div>`;
    const ma = parseOfficialRoster("MA", `${five(i => card(`Titular ${i}`))}<h5>Deputados licenciados</h5>${card("Licenciado Um")}`, "https://www.al.ma.leg.br/sitealema/deputados/");
    expect(ma.map(row => row.name)).not.toContain("Licenciado Um"); expect(ma).toHaveLength(5);
    const se = (name: string, active: boolean) => `<div class="kt-widget"><div class="kt-widget__media"><a href="parlamentar.aspx?id=${name.length}"><img alt="${name}" src="/f.jpg"></a></div>${active ? "Fale com o Deputado " : ""}${name} (PSD)</div>`;
    const rows = parseOfficialRoster("SE", `${five(i => se(`Em exercício ${i}`, true))}${se("Fora do exercício", false)}`, "https://aleselegis.al.se.leg.br/spl/parlamentares.aspx");
    expect(rows.map(row => row.name)).not.toContain("Fora do exercício"); expect(rows.every(row => row.party === "PSD")).toBe(true);
  });
  const path = process.env.CMI_ROSTER_DIR;
  it.skipIf(!path)("confere os adaptadores contra as páginas oficiais completas", () => {
    for (const uf of ["MA", "CE", "AM", "BA", "DF", "ES", "MT", "PA", "PE", "SC", "SE", "TO", "MG", "SP"]) {
      const file = `${path}/cmi-roster-${uf}.${uf === "SP" ? "xml" : uf === "MG" ? "json" : "html"}`;
      expect(existsSync(file), uf).toBe(true);
      const roster = parseOfficialRoster(uf, readFileSync(file, "utf8"));
      expect(roster.length, uf).toBeGreaterThanOrEqual(5);
      expect(roster.every(row => row.name.length >= 2 && row.profile.startsWith("https://")), uf).toBe(true);
    }
  });
});
