import { NextResponse } from "next/server";
import { createHumanSessionToken, getSessionSecret } from "@/lib/session";
import { COOKIE_NAME, getWorldConfig, HUMAN_ACTION, SESSION_MAX_AGE_SECONDS } from "@/lib/world-id";

type VerifyBody = {
  idkitResponse?: unknown;
  rp_id?: unknown;
  devBypassCode?: unknown;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractNullifier(payload: unknown) {
  if (!isPlainObject(payload)) return "";
  const firstResponse = Array.isArray(payload.responses) ? payload.responses[0] : undefined;
  const candidates = [
    payload.nullifier_hash,
    payload.nullifier,
    isPlainObject(firstResponse) ? firstResponse.nullifier : undefined,
    isPlainObject(firstResponse) ? firstResponse.nullifier_hash : undefined,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate;
  }
  return "";
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return new NextResponse("Invalid JSON body", { status: 400 });
  }
  if (!isPlainObject(rawBody)) {
    return new NextResponse("Invalid JSON body", { status: 400 });
  }
  const body = rawBody as VerifyBody;
  const config = getWorldConfig();
  let nullifierHash = "";

  if (config.devBypass && body.devBypassCode === "human") {
    nullifierHash = "dev-human";
  } else {
    const rpId = config.rpId;
    if (!rpId) return new NextResponse("Missing WORLD_RP_ID", { status: 500 });
    if (body.rp_id !== undefined && body.rp_id !== rpId) {
      return new NextResponse("Invalid WORLD_RP_ID", { status: 400 });
    }
    if (!isPlainObject(body.idkitResponse)) return new NextResponse("Missing IDKit response", { status: 400 });

    const verifyPayload = {
      ...body.idkitResponse,
      action: HUMAN_ACTION,
      environment: config.environment,
    };

    const verifyResponse = await fetch(`https://developer.world.org/api/v4/verify/${encodeURIComponent(rpId)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(verifyPayload),
    });

    const verifyJson = await verifyResponse.json().catch(() => ({}));
    if (!verifyResponse.ok || verifyJson?.success === false || verifyJson?.valid === false) {
      return NextResponse.json({ ok: false, error: verifyJson }, { status: 400 });
    }
    nullifierHash = extractNullifier(verifyJson) || extractNullifier(body.idkitResponse);
    if (!nullifierHash) {
      return NextResponse.json(
        { ok: false, error: "World ID verification did not return a nullifier" },
        { status: 400 },
      );
    }
  }

  const token = createHumanSessionToken({
    nullifierHash,
    secret: getSessionSecret(),
    maxAgeSeconds: SESSION_MAX_AGE_SECONDS,
  });

  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}
