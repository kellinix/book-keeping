import crypto from "crypto";
import { supabaseAdmin } from "../supabaseAdmin";

// Verified against HMRC user-restricted authorisation documentation on 2026-10-09.
// No configurable API host: this module can never call HMRC production.
const API = "https://test-api.service.hmrc.gov.uk";
const AUTHORIZE = "https://test-www.tax.service.gov.uk/oauth/authorize";
function configured(name: string) {
  const value = process.env[name];
  if (!value) throw new Error("HMRC sandbox configuration is incomplete");
  return value;
}
export function assertSandbox(userId: string) {
  if (
    process.env.HMRC_ENVIRONMENT !== "sandbox" ||
    !configured("HMRC_SANDBOX_USER_IDS")
      .split(",")
      .map((v) => v.trim())
      .includes(userId)
  )
    throw new Error("HMRC sandbox is restricted to approved test users");
}
function key() {
  const value = configured("HMRC_SANDBOX_TOKEN_KEY");
  if (value.length < 32)
    throw new Error("HMRC encryption key must contain at least 32 characters");
  return crypto.createHash("sha256").update(value).digest();
}
export function sealSandboxToken(value: string) {
  const iv = crypto.randomBytes(12),
    cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), encrypted]
    .map((v) => v.toString("base64url"))
    .join(".");
}
export function openSandboxToken(value: string) {
  const [iv, tag, encrypted] = value
    .split(".")
    .map((v) => Buffer.from(v, "base64url"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    "utf8"
  );
}
export function sandboxStateHash(state: string) {
  return crypto.createHash("sha256").update(state).digest("hex");
}
export async function beginSandboxAuthorization(userId: string) {
  assertSandbox(userId);
  const state = crypto.randomBytes(32).toString("base64url"),
    verifier = crypto.randomBytes(32).toString("base64url");
  const { error } = await supabaseAdmin
    .from("hmrc_sandbox_states")
    .insert({
      state_hash: sandboxStateHash(state),
      user_id: userId,
      verifier: sealSandboxToken(verifier),
      expires_at: new Date(Date.now() + 600000).toISOString(),
    });
  if (error) throw new Error("Could not start sandbox authorisation");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: configured("HMRC_SANDBOX_CLIENT_ID"),
    redirect_uri: configured("HMRC_SANDBOX_REDIRECT_URI"),
    scope: "read:self-assessment write:self-assessment",
    state,
    code_challenge: crypto
      .createHash("sha256")
      .update(verifier)
      .digest("base64url"),
    code_challenge_method: "S256",
  });
  return { state, url: `${AUTHORIZE}?${params}` };
}
async function tokenRequest(fields: Record<string, string>) {
  if (process.env.HMRC_ENVIRONMENT !== "sandbox")
    throw new Error("Production HMRC access is disabled");
  const response = await fetch(`${API}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: configured("HMRC_SANDBOX_CLIENT_ID"),
      client_secret: configured("HMRC_SANDBOX_CLIENT_SECRET"),
      ...fields,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Error(`HMRC sandbox token request failed (${response.status})`);
  const token = await response.json();
  if (
    typeof token.access_token !== "string" ||
    typeof token.refresh_token !== "string" ||
    !Number.isFinite(token.expires_in) ||
    token.expires_in <= 0
  )
    throw new Error("Invalid HMRC sandbox token response");
  return {
    access_token: sealSandboxToken(token.access_token),
    refresh_token: sealSandboxToken(token.refresh_token),
    expires_at: new Date(Date.now() + token.expires_in * 1000).toISOString(),
  };
}
export async function finishSandboxAuthorization(state: string, code: string) {
  const { data, error } = await supabaseAdmin
    .from("hmrc_sandbox_states")
    .delete()
    .eq("state_hash", sandboxStateHash(state))
    .gt("expires_at", new Date().toISOString())
    .select("user_id,verifier")
    .maybeSingle();
  if (error || !data)
    throw new Error("Sandbox authorisation expired or already used");
  assertSandbox(data.user_id);
  const tokens = await tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: configured("HMRC_SANDBOX_REDIRECT_URI"),
    code_verifier: openSandboxToken(data.verifier),
  });
  const { error: saveError } = await supabaseAdmin
    .from("hmrc_sandbox_tokens")
    .upsert({ user_id: data.user_id, ...tokens, refresh_lease: null });
  if (saveError) throw new Error("Could not store sandbox authorisation");
}
/** Claim a short database lease because HMRC refresh tokens are single-use. */
export async function refreshSandboxAuthorization(userId: string) {
  assertSandbox(userId);
  const now = new Date().toISOString(),
    lease = new Date(Date.now() + 60000).toISOString();
  const { data, error } = await supabaseAdmin
    .from("hmrc_sandbox_tokens")
    .update({ refresh_lease: lease })
    .eq("user_id", userId)
    .or(`refresh_lease.is.null,refresh_lease.lt.${now}`)
    .select("refresh_token")
    .maybeSingle();
  if (error || !data)
    throw new Error("Sandbox refresh is unavailable or already in progress");
  try {
    const tokens = await tokenRequest({
      grant_type: "refresh_token",
      refresh_token: openSandboxToken(data.refresh_token),
    });
    const { error: saveError } = await supabaseAdmin
      .from("hmrc_sandbox_tokens")
      .update({ ...tokens, refresh_lease: null })
      .eq("user_id", userId)
      .eq("refresh_lease", lease);
    if (saveError)
      throw new Error(
        "Reconnect sandbox: rotated credentials could not be saved"
      );
  } catch (e) {
    // Do not retry an uncertain single-use refresh. Require fresh authorisation.
    await supabaseAdmin
      .from("hmrc_sandbox_tokens")
      .delete()
      .eq("user_id", userId)
      .eq("refresh_lease", lease);
    throw e;
  }
}
