import { authedFetch } from '@/lib/apiClient'

/** Tope para subir a Mis Proyectos (Vercel corta el cuerpo en 4.5 MB). */
const MAX_PDF_BYTES = 4 * 1024 * 1024
const PASOS_PDF: [number, number][] = [[0.85, 1], [0.7, 1], [0.7, 0.75], [0.6, 0.5]]

function jpeg(canvas: HTMLCanvasElement, calidad: number, escala: number): string {
  if (escala === 1) return canvas.toDataURL('image/jpeg', calidad)
  const c = document.createElement('canvas')
  c.width = Math.round(canvas.width * escala)
  c.height = Math.round(canvas.height * escala)
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', calidad)
}

async function buildPDF(filename: string, elementId = 'propuesta-print') {
  const { toCanvas } = await import('html-to-image')
  const { jsPDF } = await import('jspdf')

  const source = document.getElementById(elementId)
  if (!source) return null

  // Suppress cross-origin stylesheet access errors
  const proto = CSSStyleSheet.prototype
  const originalDescriptor = Object.getOwnPropertyDescriptor(proto, 'cssRules')
  if (originalDescriptor?.get) {
    const originalGet = originalDescriptor.get
    Object.defineProperty(proto, 'cssRules', {
      get() {
        try { return originalGet.call(this) } catch { return [] }
      },
      configurable: true,
    })
  }

  // Render a clone in a fixed full-screen overlay so the browser paints it
  // at a known position (0,0) with an explicit width — avoids blank canvas
  // and viewport-offset issues.
  const overlay = document.createElement('div')
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:99999;background:#F7F8F6;overflow:auto;pointer-events:none;'

  const clone = source.cloneNode(true) as HTMLElement
  clone.style.cssText = 'width:800px;max-width:none;margin:0;'

  overlay.appendChild(clone)
  document.body.appendChild(overlay)

  try {
    await new Promise(r => setTimeout(r, 300))

    const W = clone.offsetWidth       // 800
    const H = clone.scrollHeight      // full content height

    const canvas = await toCanvas(clone, {
      pixelRatio: 2,
      backgroundColor: '#F7F8F6',
      skipFonts: true,
      width: W,
      height: H,
    })

    const A4_W_MM = 210
    const imgH_MM = (H / W) * A4_W_MM

    // JPEG y no PNG: el PNG a 2x de una propuesta larga pasaba de 4.5 MB y Vercel lo rechazaba (413).
    // Si aun así queda grande, baja calidad y luego resolución hasta caber.
    let pdf: InstanceType<typeof jsPDF> | null = null
    for (const [calidad, escala] of PASOS_PDF) {
      pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [A4_W_MM, imgH_MM], compress: true })
      pdf.addImage(jpeg(canvas, calidad, escala), 'JPEG', 0, 0, A4_W_MM, imgH_MM)
      if (pdf.output('arraybuffer').byteLength <= MAX_PDF_BYTES) break
    }
    return { pdf: pdf!, filename }
  } catch (err) {
    console.warn('[buildPDF] generation failed:', err)
    return null
  } finally {
    document.body.removeChild(overlay)
    if (originalDescriptor) {
      Object.defineProperty(proto, 'cssRules', originalDescriptor)
    }
  }
}

function uploadPDF(pdf: import('jspdf').jsPDF, proyectoId: string) {
  // El PDF va tal cual (binario), no en base64 dentro de JSON: eso lo inflaba un 33 %.
  const cuerpo = pdf.output('arraybuffer')
  if (cuerpo.byteLength > MAX_PDF_BYTES) {
    console.warn('[uploadPDF] PDF demasiado grande para Mis Proyectos:', cuerpo.byteLength)
    return Promise.resolve(null)
  }
  return authedFetch(`/api/upload-pdf?proyectoId=${encodeURIComponent(proyectoId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/pdf' },
    body: cuerpo,
  })
    .then(res => res.json())
    .then(data => {
      if (data.ok) {
        localStorage.setItem(`smt_pdf_saved_${proyectoId}`, 'true')
        window.dispatchEvent(new CustomEvent('pdf-uploaded', { detail: { proyectoId, pdfUrl: data.pdfUrl } }))
      }
      return data
    })
    .catch(err => console.warn('[uploadPDF] Failed:', err))
}

/** Descarga el PDF localmente y lo sube a Mis Proyectos */
export async function downloadPDF(filename = 'propuesta-smt.pdf', proyectoId?: string, elementId = 'propuesta-print') {
  const result = await buildPDF(filename, elementId)
  if (!result) return
  result.pdf.save(filename)
  if (proyectoId) uploadPDF(result.pdf, proyectoId)
}

/** Solo sube el PDF a Mis Proyectos sin descargarlo localmente */
export async function autoSavePDF(filename = 'propuesta-smt.pdf', proyectoId?: string) {
  if (!proyectoId) return
  if (localStorage.getItem(`smt_pdf_saved_${proyectoId}`)) return
  const result = await buildPDF(filename)
  if (!result) return
  uploadPDF(result.pdf, proyectoId)
}
