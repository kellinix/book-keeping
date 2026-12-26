const assert = require("assert"),
  load = require("./load-ts");
let currentUser = { id: "user-a" },
  inserted = [],
  conflict = false;
const admin = {
  from(table) {
    const q = {
      select() {
        return q;
      },
      eq() {
        return q;
      },
      in() {
        return q;
      },
      insert(rows) {
        inserted = rows;
        return q;
      },
      then(resolve) {
        return Promise.resolve(
          table === "bank_accounts"
            ? { data: [] }
            : inserted.length
            ? {
                data: inserted.map((r, i) => ({
                  id: String(i),
                  source: r.source,
                })),
                error: conflict ? { code: "23505" } : null,
              }
            : { data: [], error: null }
        ).then(resolve);
      },
    };
    return q;
  },
};
const mocks = {
  "../../../lib/auth": { getUserFromAuthHeader: async () => currentUser },
  "../../../lib/profiles": { ensureProfileForUser: async () => {} },
  "../../../lib/supabaseAdmin": { supabaseAdmin: admin },
  "../../../lib/truelayer": { trueLayerAccountRef: () => "ref" },
};
const { POST } = load("app/api/transactions/route.ts", mocks);
const request = (body) =>
  new Request("http://localhost/api/transactions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const valid = {
  amount: "0.29",
  type: "expense",
  transaction_date: "2026-10-09",
  description: "Hosting",
  currency: "GBP",
  source: "voice",
  user_confirmed: true,
};
(async () => {
  currentUser = null;
  assert.equal((await POST(request(valid))).status, 401);
  currentUser = { id: "user-a" };
  for (const changes of [
    { amount: "0.001" },
    { amount: "-1" },
    { type: "transfer" },
    { transaction_date: "2026-02-30" },
    { user_confirmed: false },
    { amount: "NaN" },
  ])
    assert.equal((await POST(request({ ...valid, ...changes }))).status, 400);
  assert.equal(
    (await POST(request({ ...valid, bank_account_id: "someone-elses" })))
      .status,
    403
  );
  assert.equal((await POST(request(valid))).status, 201);
  assert.equal(inserted[0].amount_pence, 29);
  assert.equal(inserted[0].user_id, "user-a");
  inserted = [];
  conflict = true;
  assert.equal((await POST(request(valid))).status, 409);
  let args;
  const { reserveUsage } = load("lib/usage.ts", {
    "./supabaseAdmin": {
      supabaseAdmin: {
        rpc: async (name, a) => {
          args = a;
          return { data: false, error: null };
        },
      },
    },
  });
  assert.equal((await reserveUsage("user-a", "voice")).status, 429);
  assert.equal(args.p_user_id, "user-a");
  const failure = load("lib/usage.ts", {
    "./supabaseAdmin": {
      supabaseAdmin: { rpc: async () => ({ error: { message: "offline" } }) },
    },
  });
  assert.equal((await failure.reserveUsage("user-a", "voice")).status, 503);
  console.log(
    "Transaction API validation, ownership, duplicate conflict and fail-closed usage tests passed"
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
