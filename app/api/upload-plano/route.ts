import { NextRequest, NextResponse } from 'next/server'
import { requireUser, unauthorized } from '@/lib/api-auth'
import { rutaPlano, esDelUsuario, subirPdf, leerPdf } from '@/lib/pdfStorage'


// Sube el plano/predial que el usuario aporta para su terreno (PREFORMA, Bloque 2 — 2.3).
// Mismo bucket privado (propuestas-land, desde 21-dic-2026; el bucket «propuestas» nunca existió) y mecanismo que app/api/upload-pdf/route.ts (que sube el PDF de
// salida de la propuesta), con un sufijo de path distinto para no pisarlo. Devuelve la RUTA del archivo (bucket privado,
// no hay enlace público); se guarda en form.planoUrl del lado del cliente y viaja con el autoguardado normal del
// proyecto — este endpoint solo sube el archivo, no toca la tabla proyectos.
//
// No extrae el polígono del PDF — eso es "objetivo final" en el documento de mejoras (§2.2),
// no algo que este endpoint deba resolver.
export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return unauthorized()

  // Binario (application/pdf) con ?proyectoId= — antes base64 en JSON (topaba en ~3.3 MB por el límite de Vercel).
  const proyectoId = req.nextUrl.searchParams.get('proyectoId') ?? ''
  if (!(await esDelUsuario(proyectoId, user.id))) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 })
  }
  const buffer = await leerPdf(req)
  if (!buffer) return NextResponse.json({ error: 'El archivo debe ser un PDF' }, { status: 400 })

  const ruta = rutaPlano(proyectoId)
  const subida = await subirPdf(ruta, buffer)
  if (!subida.ok) return NextResponse.json({ error: subida.error }, { status: subida.status })
  return NextResponse.json({ ok: true, planoUrl: ruta })
}
