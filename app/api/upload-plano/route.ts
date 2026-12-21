import { NextRequest, NextResponse } from 'next/server'
import { requireUser, unauthorized } from '@/lib/api-auth'
import { rutaPlano, esDelUsuario, enlaceDeSubida, MAX_PLANO_MB } from '@/lib/pdfStorage'


// Prepara la subida del plano/predial que el usuario aporta para su terreno (PREFORMA, Bloque 2 — 2.3).
// Mismo bucket privado (propuestas-land, desde 21-dic-2026; el bucket «propuestas» nunca existió) y mecanismo que app/api/upload-pdf/route.ts (que sube el PDF de
// salida de la propuesta), con un sufijo de path distinto para no pisarlo. Devuelve la RUTA del archivo (bucket privado,
// no hay enlace público); se guarda en form.planoUrl del lado del cliente y viaja con el autoguardado normal del
// proyecto — este endpoint no recibe el archivo ni toca la tabla proyectos: devuelve un enlace firmado y el navegador
// sube el PDF directo a Supabase (sin el límite de 4.5 MB de Vercel; tope = MAX_PLANO_MB del bucket).
//
// No extrae el polígono del PDF — eso es "objetivo final" en el documento de mejoras (§2.2),
// no algo que este endpoint deba resolver.
export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return unauthorized()

  const proyectoId = req.nextUrl.searchParams.get('proyectoId') ?? ''
  if (!(await esDelUsuario(proyectoId, user.id))) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 })
  }

  const ruta = rutaPlano(proyectoId)
  const uploadUrl = await enlaceDeSubida(ruta)
  if (!uploadUrl) return NextResponse.json({ error: 'No se pudo preparar la subida' }, { status: 502 })
  return NextResponse.json({ ok: true, uploadUrl, planoUrl: ruta, maxMB: MAX_PLANO_MB })
}
