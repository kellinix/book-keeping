import { NextRequest, NextResponse } from "next/server";
import { finishSandboxAuthorization } from "../../../../../lib/tax-submission/sandbox";
export async function GET(req: NextRequest) {
  const state = req.nextUrl.searchParams.get("state"),
    code = req.nextUrl.searchParams.get("code");
  const cookie = req.cookies.get("hmrc_sandbox_state")?.value;
  let status = "failed";
  if (
    state &&
    code &&
    cookie &&
    state === cookie &&
    !req.nextUrl.searchParams.get("error")
  ) {
    try {
      await finishSandboxAuthorization(state, code);
      status = "connected";
    } catch {
      status = "failed";
    }
  }
  const response = NextResponse.redirect(
    new URL(`/tax?hmrc_sandbox=${status}`, req.url)
  );
  response.cookies.set("hmrc_sandbox_state", "", {
    httpOnly: true,
    path: "/api/hmrc/sandbox",
    maxAge: 0,
  });
  return response;
}
