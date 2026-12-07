import { NextResponse } from "next/server";
import { activeAdvertisements } from "@/lib/advertising/store";
export const runtime="nodejs";
export async function GET(){const advertisements=await activeAdvertisements();return NextResponse.json({advertisement:advertisements[0]??null,advertisements},{headers:{"Cache-Control":"no-store"}});}
