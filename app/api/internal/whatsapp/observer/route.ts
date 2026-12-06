import { handleObserver } from "@/lib/whatsapp/observer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function observer(request: Request) {
  return handleObserver(request, {
    enabled: process.env.SPV_WA_OBSERVER_ENABLED === "true",
    appSecret: process.env.SPV_WA_OBSERVER_APP_SECRET ?? "",
    verifyToken: process.env.SPV_WA_OBSERVER_VERIFY_TOKEN ?? "",
    businessAccountId: process.env.SPV_WA_OBSERVER_WABA_ID ?? "",
    phoneNumberId: process.env.SPV_WA_OBSERVER_PHONE_ID ?? "",
    startUnix: Number(process.env.SPV_WA_OBSERVER_START_UNIX),
  });
}

export async function GET(request: Request) { return observer(request); }
export async function POST(request: Request) { return observer(request); }
