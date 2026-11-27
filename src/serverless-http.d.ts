declare module "serverless-http" {
  type Handler = (event: unknown, context: unknown) => Promise<unknown>;
  const serverless: (app: unknown, options?: unknown) => Handler;
  export default serverless;
}
