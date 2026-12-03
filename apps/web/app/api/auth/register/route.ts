import { authenticate } from "@/lib/server-auth";

export async function POST(request: Request): Promise<Response> {
  return authenticate(request, "register");
}
