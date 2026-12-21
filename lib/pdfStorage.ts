// PDF de la propuesta en Supabase Storage (solo servidor). Bucket PRIVADO `propuestas-land` (creado el
// 21-dic-2026; la propuesta es confidencial): en `proyectos.pdf_url` se guarda la ruta
// («propuestas-land/<id>.pdf») y /api/proyectos la cambia por un enlace firmado que dura una hora.
const SUPABASE_URL = process.env.SUPABASE_URL!
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY!

export const BUCKET_PDF = 'propuestas-land'
const EXPIRA_S = 60 * 60

export const rutaPdf = (proyectoId: string) => `${BUCKET_PDF}/${proyectoId}.pdf`

/** Enlaces firmados para varias rutas «propuestas-land/…». Las que no son del bucket o fallan quedan fuera. */
export async function firmarPdfs(rutas: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const prefijo = `${BUCKET_PDF}/`
  const paths = rutas.filter(r => r.startsWith(prefijo)).map(r => r.slice(prefijo.length))
  if (paths.length === 0) return out
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${BUCKET_PDF}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: EXPIRA_S, paths }),
    cache: 'no-store',
  })
  if (!res.ok) return out
  const data = (await res.json()) as { path: string | null; signedURL: string | null; error: string | null }[]
  for (const d of data) {
    if (d.path && d.signedURL && !d.error) out.set(prefijo + d.path, `${SUPABASE_URL}/storage/v1${d.signedURL}`)
  }
  return out
}

export const rutaPlano = (proyectoId: string) => `${BUCKET_PDF}/${proyectoId}-plano.pdf`

/** Revisa que el proyecto exista y sea del usuario (antes de escribir en Storage). */
export async function esDelUsuario(proyectoId: string, usuarioId: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(proyectoId)) return false
  const res = await fetch(`${SUPABASE_URL}/rest/v1/proyectos?select=id&id=eq.${proyectoId}&usuario_id=eq.${usuarioId}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
    cache: 'no-store',
  })
  return res.ok && ((await res.json()) as unknown[]).length > 0
}

/** Sube (o reemplaza) un PDF en el bucket privado. */
export async function subirPdf(ruta: string, buffer: Buffer): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${ruta}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/pdf', 'x-upsert': 'true' },
    body: new Uint8Array(buffer),
  })
  if (res.ok) return { ok: true }
  return { ok: false, status: res.status, error: `Storage error: ${await res.text()}` }
}

/** Lee el cuerpo binario y revisa que sea un PDF. */
export async function leerPdf(req: Request): Promise<Buffer | null> {
  const buffer = Buffer.from(await req.arrayBuffer())
  return buffer.length > 0 && buffer.subarray(0, 5).toString('latin1') === '%PDF-' ? buffer : null
}

/** Tope por archivo del bucket (el máximo del plan de Supabase). */
export const MAX_PLANO_MB = 50

/**
 * Enlace firmado para que el NAVEGADOR suba el archivo directo a Supabase (PUT), sin pasar por Vercel
 * (que corta el cuerpo en 4.5 MB). Dura 2 horas y solo sirve para esa ruta.
 */
export async function enlaceDeSubida(ruta: string): Promise<string | null> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/upload/sign/${ruta}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'x-upsert': 'true' },
    cache: 'no-store',
  })
  if (!res.ok) return null
  const { url } = (await res.json()) as { url?: string }
  return url ? `${SUPABASE_URL}/storage/v1${url}` : null
}
