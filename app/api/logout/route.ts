import { NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/world-id";

export async function POST(_request?: Request) {
  const response = new NextResponse(null, {
    status: 303,
    headers: { location: "/" },
  });
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
