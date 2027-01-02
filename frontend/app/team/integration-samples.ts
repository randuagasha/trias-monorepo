export const formats = ["Aplikasi sudah mendukung webhook", "Node.js / Bun", "Python", "Lereng Kopi"] as const;
export type Format = (typeof formats)[number];

export function integrationSamples(baseUrl: string, slug: string) {
  const path = "/api/incidents/report";
  const endpoint = baseUrl + path;
  const service = JSON.stringify(slug);
  const test = JSON.stringify({
    serviceSlug: slug, title: "Uji koneksi", description: "Pemeriksaan webhook TRIASE", testOnly: true,
  }, null, 2);
  const shellJson = test.replaceAll("'", "'\\''");
  const env = `TRIASE_API_URL=${baseUrl}
TRIASE_WEBHOOK_KEY=<kunci-project>`;
  const command = `curl --fail-with-body -X POST "$TRIASE_API_URL${path}" \\
  -H 'Content-Type: application/json' \\
  -H "x-webhook-key: $TRIASE_WEBHOOK_KEY" \\
  --data '${shellJson}'`;
  const powershell = `$body = '${test.replaceAll("'", "''")}'
Invoke-RestMethod -Method Post -Uri "$env:TRIASE_API_URL${path}" \`
  -ContentType 'application/json' \`
  -Headers @{ 'x-webhook-key' = $env:TRIASE_WEBHOOK_KEY } -Body $body`;
  const node = `// Panggil dari penanganan error di server.
export async function laporError(judul, deskripsi, eventId) {
  const url = process.env.TRIASE_API_URL;
  const key = process.env.TRIASE_WEBHOOK_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetch(url + "${path}", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-key": key
      },
      body: JSON.stringify({
        serviceSlug: ${service},
        title: judul.slice(0, 200),
        description: deskripsi.slice(0, 4000),
        eventId
      }),
      signal: AbortSignal.timeout(5000),
      redirect: "error"
    });
    if (!res.ok) console.warn("TRIASE HTTP", res.status);
    return res.ok;
  } catch {
    console.warn("TRIASE tidak bisa dihubungi");
    return false;
  }
}

// Di dalam catch, sebelum meneruskan error asli
// await laporError("Checkout gagal", "Pembayaran tidak diproses", crypto.randomUUID());`;
  const python = `import json, os, urllib.request, uuid

def lapor_error(judul, deskripsi, event_id):
    try:
        body = json.dumps({
            "serviceSlug": ${service},
            "title": judul[:200],
            "description": deskripsi[:4000],
            "eventId": event_id
        }).encode()
        url = os.environ["TRIASE_API_URL"] + "${path}"
        request = urllib.request.Request(url, data=body, headers={
            "Content-Type": "application/json",
            "x-webhook-key": os.environ["TRIASE_WEBHOOK_KEY"]
        })
        with urllib.request.urlopen(request, timeout=5) as response:
            return response.status in (200, 201)
    except (KeyError, ValueError, OSError):
        return False

# Di dalam except
# lapor_error("Checkout gagal", "Pembayaran tidak diproses", str(uuid.uuid4()))`;
  return { endpoint, test, env, command, powershell, node, python };
}
