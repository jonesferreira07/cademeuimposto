// Módulo leve, seguro para o navegador: população residente estimada pelo IBGE.
import data from "../data/state-population.json";
import { getState } from "./states";

export const POPULATION = { year: data.year, publisher: data.publisher, source: data.source };
export function population(uf?: string | null) {
  if (!uf) return data.brazil;
  const state = getState(uf);
  return state ? (data.states as Record<string, number>)[state.code] ?? null : null;
}
export function perCapita(total: number | null, uf?: string | null) {
  const people = population(uf);
  return total === null || !people ? null : total / people;
}
