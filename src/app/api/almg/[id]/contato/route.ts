import { NextResponse } from "next/server";
import { almgContact } from "@/lib/almg";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { return NextResponse.json(await almgContact((await params).id)); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Contato indisponível." }, { status: 502 }); }
}
