import { proxyApiRequest } from "@/lib/server-api";

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

async function handle(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { path } = await context.params;
  return proxyApiRequest(request, path);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
