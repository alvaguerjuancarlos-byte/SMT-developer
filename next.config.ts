import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ['playwright-core'],
  // @smt/shared-realestate se publica como .ts fuente sin paso de build propio -- Turbopack no
  // transpila TS dentro de node_modules por default (encontrado 2026-10-03 probando el mismo
  // paquete en smtbroker; next dev/build nunca se corrió aquí tras la extracción, solo tsc/vitest,
  // así que este repo tenía el mismo bug latente sin detectar).
  transpilePackages: ['@smt/shared-realestate'],
  // Fase 6 de SMT Terra (21-dic-2026): «Quiero buscar un terreno» vive ahora en SMT Terra. Las búsquedas
  // nuevas se mandan allá; /analisis/flujo-b y /propuesta/flujo-b se quedan para abrir proyectos B ya guardados.
  async redirects() {
    return [
      { source: '/prospeccion/flujo-b', destination: 'https://smt-lands.vercel.app/prospeccion/flujo-b', permanent: false },
      { source: '/prospeccion/flujo-b/buscando', destination: 'https://smt-lands.vercel.app/prospeccion/flujo-b', permanent: false },
    ]
  },
};

export default nextConfig;
