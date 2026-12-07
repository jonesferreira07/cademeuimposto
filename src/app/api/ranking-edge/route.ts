import { NextResponse } from "next/server";
import { stateTaxRankingEdge } from "@/lib/tax-counter-edge";

export const runtime = "edge";

// Ranking de tributos por UF pela rede Edge: a função Node não consegue a conexão TLS com o Impostômetro em produção.
export async function GET() {
  try {
    return NextResponse.json(await stateTaxRankingEdge(), { headers: { "Cache-Control": "public, s-maxage=60" } });
  } catch (error) {
    console.error("[ranking-edge]", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Ranking indisponível." }, { status: 502 });
  }
}
