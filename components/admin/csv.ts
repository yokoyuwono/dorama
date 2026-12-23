/** Tiny RFC-4180-ish CSV parser (quotes, escaped quotes, CRLF, ; or , delimiter). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/)[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** Rows as objects keyed by lower-cased header. */
export function csvToObjects(text: string): Array<Record<string, string>> {
  const [header, ...body] = parseCsv(text);
  if (!header) return [];
  const keys = header.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

export const CSV_COLUMNS = ["product_name", "benefits", "audience", "style", "action", "image_file"] as const;

export const CSV_TEMPLATE =
  CSV_COLUMNS.join(",") +
  "\n" +
  '"Serum Glowing Vit C","Mencerahkan kulit kusam dalam 14 hari, ringan & cepat meresap","Wanita 20-35 tahun pekerja kantoran",racun_shopee,video_hemat_5,serum.jpg\n' +
  '"Kopi Susu Gula Aren 1L","Creamy, manis pas, tahan 5 hari di kulkas","Mahasiswa & pekerja WFH",review_jujur,image_ad,kopi.png\n';
