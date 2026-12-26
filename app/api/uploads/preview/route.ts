import { NextResponse } from "next/server";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import crypto from "crypto";
import { getUserFromAuthHeader } from "../../../../lib/auth";
import { ensureProfileForUser } from "../../../../lib/profiles";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
export async function POST(req: Request) {
  const user = await getUserFromAuthHeader(req.headers.get("authorization"));
  if (!user?.id)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await ensureProfileForUser(user);
    const form = await req.formData(),
      file = form.get("file");
    if (!(file instanceof File))
      return NextResponse.json({ error: "Choose a file" }, { status: 400 });
    const name = file.name || "upload",
      ext = name.toLowerCase().split(".").pop();
    if (!["csv", "xlsx", "xls"].includes(ext || ""))
      return NextResponse.json({ error: "Use CSV or XLSX" }, { status: 415 });
    if (file.size > 25 * 1024 * 1024)
      return NextResponse.json(
        { error: "File must be 25 MB or smaller" },
        { status: 413 }
      );
    const buffer = Buffer.from(await file.arrayBuffer());
    let rows: any[] = [],
      fields: string[] = [];
    if (ext === "csv") {
      const parsed = Papa.parse(buffer.toString("utf8"), {
        header: true,
        skipEmptyLines: true,
      });
      if (parsed.errors.length)
        return NextResponse.json(
          { error: parsed.errors[0].message },
          { status: 400 }
        );
      rows = parsed.data;
      fields = parsed.meta.fields || [];
    } else {
      const workbook = XLSX.read(buffer, { type: "buffer", sheetRows: 1002 });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet)
        return NextResponse.json(
          { error: "Workbook has no worksheets" },
          { status: 400 }
        );
      rows = XLSX.utils.sheet_to_json(sheet, { raw: true, defval: "" });
      fields = Object.keys(rows[0] || {});
    }
    if (!rows.length || rows.length > 1000 || fields.length > 100)
      return NextResponse.json(
        {
          error:
            "Use a non-empty file with at most 1,000 rows and 100 columns. Split larger files; no records were imported.",
        },
        { status: 400 }
      );
    const digest = crypto.createHash("sha256").update(buffer).digest("hex");
    const { data: existing, error: lookupError } = await supabaseAdmin
      .from("uploads")
      .select("id,key")
      .eq("user_id", user.id)
      .eq("sha256", digest)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (existing)
      return NextResponse.json({
        rows,
        fields,
        upload: existing,
        duplicateUpload: true,
      });
    const key = `bank-statements/${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error: storageError } = await supabaseAdmin.storage
      .from("uploads")
      .upload(key, buffer, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });
    if (storageError) throw storageError;
    const { data: upload, error: metadataError } = await supabaseAdmin
      .from("uploads")
      .insert({
        user_id: user.id,
        key,
        name,
        size: file.size,
        content_type: file.type,
        sha256: digest,
      })
      .select("id,key")
      .single();
    if (metadataError) {
      await supabaseAdmin.storage.from("uploads").remove([key]);
      throw metadataError;
    }
    return NextResponse.json({ rows, fields, upload });
  } catch {
    return NextResponse.json(
      {
        error:
          "Could not parse and securely preserve this file. No records were imported.",
      },
      { status: 503 }
    );
  }
}
