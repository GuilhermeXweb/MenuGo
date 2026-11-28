import serverless from "serverless-http";

type ApiEvent = {
  httpMethod: string;
  path: string;
  rawPath: string;
  headers: Record<string, string>;
  queryStringParameters: Record<string, string> | null;
  body: string | Buffer | undefined;
  isBase64Encoded: boolean;
  requestContext: {
    identity: {
      sourceIp: string;
    };
  };
};

type ApiResult = {
  statusCode: number;
  headers?: Record<string, string | string[]>;
  multiValueHeaders?: Record<string, string[]>;
  body?: string;
  isBase64Encoded?: boolean;
};

export async function handleApiRequest(request: Request, path: string): Promise<Response> {
  const requestUrl = new URL(path, "http://menugo.local");
  const body = request.method === "GET" || request.method === "HEAD"
    ? undefined
    : Buffer.from(await request.text(), "utf8");

  // Importação tardia mantém a UI client-only separada da camada Node/Mongoose.
  const { app } = await import("../../apps/api/src/app");
  const { connectDatabase } = await import("../../apps/api/src/database");
  const headers = Object.fromEntries(request.headers.entries());
  const sourceIp = headers["x-real-ip"] ?? headers["x-forwarded-for"]?.split(",", 1)[0]?.trim() ?? "127.0.0.1";
  if (body !== undefined && body.length > 0) {
    headers["content-type"] = headers["content-type"] ?? "application/json";
    headers["content-length"] = String(body.length);
    headers["x-menugo-json-body"] = body.toString("base64");
    delete headers["transfer-encoding"];
  }
  const event: ApiEvent = {
    httpMethod: request.method,
    path: requestUrl.pathname,
    rawPath: requestUrl.pathname,
    headers,
    queryStringParameters: Object.fromEntries(requestUrl.searchParams.entries()),
    body,
    isBase64Encoded: false,
    requestContext: { identity: { sourceIp } },
  };

  await connectDatabase();

  const handler = serverless(app, { requestId: false });
  const result = await handler(event as never, {} as never) as ApiResult;
  const responseHeaders = new Headers();
  for (const [name, value] of Object.entries(result.headers ?? {})) {
    if (Array.isArray(value)) value.forEach((item) => responseHeaders.append(name, item));
    else responseHeaders.set(name, value);
  }
  for (const [name, values] of Object.entries(result.multiValueHeaders ?? {})) {
    values.forEach((value) => responseHeaders.append(name, value));
  }

  const responseBody = result.isBase64Encoded && result.body
    ? Buffer.from(result.body, "base64")
    : result.body;
  const bodylessStatus = [204, 205, 304].includes(result.statusCode);
  return new Response(bodylessStatus ? null : responseBody, {
    status: result.statusCode,
    headers: responseHeaders,
  });
}
