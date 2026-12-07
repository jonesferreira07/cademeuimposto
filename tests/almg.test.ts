import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { almgContact, almgId, almgIndemnity } from "../src/lib/almg";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("ALMG · verba indenizatória", () => {
  it("soma por mês, agrupa categorias e fornecedores e não trata mês sem registro como zero", async () => {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-10-20T12:00:00Z"));
    const fetch = vi.fn(async (url: string) => {
      if (url.includes("/2026/9?")) return json({ list: [
        { dataReferencia: { $: "2026-09-01" }, descTipoDespesa: "Locação de veículos", valor: 10500, listaDetalheVerba: { id: 15, valorReembolsado: 10500, valorDespesa: 10500, dataEmissao: { $: "2026-09-30" }, cpfCnpj: "12305622000107", nomeEmitente: "Locadora A", descDocumento: "NF 1" } },
        { descTipoDespesa: "Combustível", valor: 300.1, listaDetalheVerba: [{ id: 1, valorReembolsado: 200.05, valorDespesa: 250, dataEmissao: { $: "2026-09-02" }, cpfCnpj: "11111111000111", nomeEmitente: "Posto B" }, { id: 2, valorReembolsado: 100.05, dataEmissao: { $: "2026-09-03" }, cpfCnpj: "11111111000111", nomeEmitente: "Posto B" }] },
      ] });
      return json({ list: [] });
    });
    vi.stubGlobal("fetch", fetch);
    const month = await almgIndemnity("12193", 2026, 9);
    expect(month.total).toBe(10800.1);
    expect(month.categories).toEqual([{ name: "Locação de veículos", value: 10500 }, { name: "Combustível", value: 300.1 }]);
    expect(month.suppliers[1]).toEqual({ name: "Posto B · 11.111.111/0001-11", value: 300.1 });
    expect(month.documents).toHaveLength(3);
    expect(month.documents[0]).toMatchObject({ date: "2026-09-30", supplier: "Locadora A", reimbursed: 10500 });
    const empty = await almgIndemnity("12193", 2026, 8);
    expect(empty.total).toBeNull(); expect(empty.monthsWithoutData).toEqual([8]);
    const year = await almgIndemnity("12193", 2026);
    expect(year.total).toBe(10800.1); expect(year.monthsWithData).toEqual([9]); expect(year.monthsWithoutData).toHaveLength(9);
  });
  it("recusa identificadores fora do padrão e falha sem inventar total", async () => {
    expect(() => almgId("../x")).toThrow();
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 503)));
    await expect(almgIndemnity("12193", 2026, 1)).rejects.toThrow(/ALMG indisponível/);
  });
});

describe("ALMG · contato", () => {
  it("completa o domínio do e-mail, ignora fax e aceita endereço único", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ deputado: { nome: "Fulano", nomeServidor: "FULANO DE TAL", emails: [{ tipo: "1", endereco: "dep.fulano" }], redesSociais: [{ redeSocial: { nome: "Instagram" }, url: "https://www.instagram.com/fulano/" }, { redeSocial: { nome: "X" }, url: "javascript:alert(1)" }], enderecos: { descTipo: "Gabinete", logradouro: "Rua Rodrigues Caldas", numero: "30", bairro: "Santo Agostinho", cep: "30190921", municipio: { nome: "Belo Horizonte", uf: "MG" }, telefones: [{ ddd: "31", numero: "21085875", fax: "S" }, { ddd: "31", numero: "21085877", fax: "N" }] } } })));
    const contact = await almgContact("12193");
    expect(contact.emails).toEqual(["dep.fulano@almg.gov.br"]);
    expect(contact.social).toEqual([{ name: "Instagram", url: "https://www.instagram.com/fulano/" }]);
    expect(contact.addresses[0].phones).toEqual(["(31) 2108-5877"]);
    expect(contact.addresses[0].text).toContain("Belo Horizonte/MG");
  });
});

describe("Emendas estaduais de MG · arquivo gerado", () => {
  const folder = new URL("../public/data/mg-emendas/", import.meta.url);
  it.skipIf(!existsSync(folder))("tem totais coerentes com as indicações e exclui reprovadas", () => {
    const files = readdirSync(folder).filter(name => /^\d+\.json$/.test(name));
    expect(files.length).toBeGreaterThan(50);
    for (const name of files) {
      const data = JSON.parse(readFileSync(new URL(name, folder), "utf8"));
      const valid = data.items.filter((item: { status: string | null }) => !/REPROVAD/i.test(item.status || ""));
      const sum = (key: string) => valid.reduce((total: number, item: Record<string, number>) => total + Math.round(item[key] * 100), 0) / 100;
      expect(data.totals.count).toBe(data.items.length);
      expect(data.totals.indicated).toBeCloseTo(sum("indicated"), 2);
      expect(data.totals.paid).toBeCloseTo(sum("paid"), 2);
      expect(data.totals.paid).toBeLessThanOrEqual(data.totals.committed + 0.01);
    }
  });
});
