import { NextResponse } from "next/server";
import { getUserIdFromAuthHeader } from "../../../../../lib/auth";
import { beginSandboxAuthorization } from "../../../../../lib/tax-submission/sandbox";
export async function POST(req: Request) {
  const userId = await getUserIdFromAuthHeader(
    req.headers.get("authorization")
  );
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    if (body.confirmation !== "SANDBOX_TEST_DATA_ONLY")
      return NextResponse.json(
        { error: "Confirm sandbox test data only" },
        { status: 400 }
      );
    const auth = await beginSandboxAuthorization(userId);
    const response = NextResponse.json({
      url: auth.url,
      environment: "sandbox",
    });
    response.cookies.set("hmrc_sandbox_state", auth.state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/hmrc/sandbox",
      maxAge: 600,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "HMRC sandbox is not configured for this test user" },
      { status: 503 }
    );
  }
}
