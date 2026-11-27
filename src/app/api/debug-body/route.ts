export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.text();
  return Response.json({
    length: body.length,
    contentLength: request.headers.get("content-length"),
    contentType: request.headers.get("content-type"),
  });
}
