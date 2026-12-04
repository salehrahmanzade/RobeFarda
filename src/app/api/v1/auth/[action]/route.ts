import { NextResponse } from "next/server";
import { loginAccount, registerAccount, updateAccountProfile } from "@/application/accounts";
import { AccountRateLimit, accountForSession, accountPasswords, createAccountStore } from "@/infrastructure/auth/accounts";
import { requestSessionToken, SESSION_COOKIE } from "@/infrastructure/auth/session";
import { UnauthorizedError, ValidationError } from "@/domain/errors";
import { errorResponse, mapErrorToHttpResponse, okResponse } from "@/shared/utils/api-response";

type Context = { params: Promise<{ action: string }> };
const privateHeaders = { "Cache-Control": "no-store" };

function fail(error: unknown) {
  if (error instanceof AccountRateLimit) {
    return NextResponse.json(errorResponse("RATE_LIMITED", "Too many attempts. Try again later."), {
      status: 429, headers: privateHeaders,
    });
  }
  const mapped = mapErrorToHttpResponse(error);
  return NextResponse.json(mapped.body, { status: mapped.status, headers: privateHeaders });
}

function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.APP_ORIGIN || new URL(request.url).origin;
  if (origin !== expectedOrigin) throw new UnauthorizedError("Invalid request origin");
}

async function bodyOf(request: Request): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    throw new ValidationError("Expected JSON");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ValidationError("Expected a JSON body");
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        throw new ValidationError("Request body too large");
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError("Invalid JSON");
  } finally {
    reader.releaseLock();
  }
}

function cookieResponse(token: string, expiresAt: Date, request: Request) {
  const response = NextResponse.json(okResponse({ authenticated: Boolean(token) }), { headers: privateHeaders });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: (process.env.APP_ORIGIN || request.url).startsWith("https:"),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return response;
}

async function requireAccount(request: Request) {
  const token = requestSessionToken(request);
  const profile = token ? await accountForSession(token) : null;
  if (!profile) throw new UnauthorizedError("Sign in required");
  return profile;
}

export async function POST(request: Request, context: Context) {
  try {
    const { action } = await context.params;
    assertSameOrigin(request);
    const store = createAccountStore();
    const currentToken = requestSessionToken(request);
    if (action === "logout") {
      if (currentToken) await store.revokeSession(currentToken);
      return cookieResponse("", new Date(0), request);
    }
    if (action !== "login" && action !== "register") {
      return new Response(null, { status: 404 });
    }
    const input = await bodyOf(request);
    const authenticate = action === "login" ? loginAccount : registerAccount;
    const session = await authenticate(store, accountPasswords, input);
    if (currentToken) await store.revokeSession(currentToken);
    return cookieResponse(session.token, session.expiresAt, request);
  } catch (error) {
    return fail(error);
  }
}

export async function GET(request: Request, context: Context) {
  try {
    if ((await context.params).action !== "me") return new Response(null, { status: 404 });
    return NextResponse.json(okResponse(await requireAccount(request)), { headers: privateHeaders });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    if ((await context.params).action !== "me") return new Response(null, { status: 404 });
    assertSameOrigin(request);
    const account = await requireAccount(request);
    const profile = await updateAccountProfile(createAccountStore(), account.userId, await bodyOf(request));
    return NextResponse.json(okResponse(profile), { headers: privateHeaders });
  } catch (error) {
    return fail(error);
  }
}
