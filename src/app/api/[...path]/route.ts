import { handleApiRequest } from "../../../server/api-app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ path: string[] }> };

async function route(request: Request, context: RouteContext) {
  const { path } = await context.params;
  if (path.join("/") === "debug-catchall") {
    const body = await request.text();
    return Response.json({ length: body.length, body });
  }
  const url = new URL(request.url);
  return handleApiRequest(request, `${url.pathname}${url.search}`);
}

export const GET = route;
export const POST = route;
export const PATCH = route;
export const PUT = route;
export const DELETE = route;
