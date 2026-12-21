import { NextRequest, NextResponse } from 'next/server'
import { requireUser, unauthorized } from '@/lib/api-auth'
import { rutaPdf, firmarPdfs, esDelUsuario, subirPdf, leerPdf } from '@/lib/pdfStorage'

const SUPABASE_URL = process.env.SUPABASE_URL!
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_KEY!

// PDF de la propuesta → bucket privado propuestas-land. Llega binario (application/pdf) con ?proyectoId=.
// Antes llegaba en base64 dentro de JSON a un bucket «propuestas» que nunca existió (21-dic-2026).
export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return unauthorized()

  const proyectoId = req.nextUrl.searchParams.get('proyectoId') ?? ''
  if (!(await esDelUsuario(proyectoId, user.id))) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 })
  }
  const buffer = await leerPdf(req)
  if (!buffer) return NextResponse.json({ error: 'Se esperaba un PDF' }, { status: 400 })

  const ruta = rutaPdf(proyectoId)
  const subida = await subirPdf(ruta, buffer)
  if (!subida.ok) return NextResponse.json({ error: subida.error }, { status: subida.status })

  // Guarda la ruta (no un enlace público); /api/proyectos la firma al listar.
  const updateRes = await fetch(`${SUPABASE_URL}/rest/v1/proyectos?id=eq.${proyectoId}&usuario_id=eq.${user.id}`, {
    method: 'PATCH',
    headers: {
      'apikey':        SERVICE_KEY,
      'Authorization': `Bearer ${SERVICE_KEY}`,
      'Content-Type':  'application/json',
      'Prefer':        'return=minimal',
    },
    body: JSON.stringify({ pdf_url: ruta }),
  })
  if (!updateRes.ok) {
    return NextResponse.json({ error: `DB error: ${await updateRes.text()}` }, { status: updateRes.status })
  }

  const pdfUrl = (await firmarPdfs([ruta])).get(ruta) ?? null
  return NextResponse.json({ ok: true, pdfUrl })
}
