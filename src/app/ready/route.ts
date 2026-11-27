import { isDatabaseReady } from "../../server/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  if (!isDatabaseReady()) {
    return Response.json(
      { error: { code: "DATABASE_UNAVAILABLE", message: "Banco de dados indisponível." } },
      { status: 503 },
    );
  }
  return Response.json({ status: "ready", service: "menugo" });
}
