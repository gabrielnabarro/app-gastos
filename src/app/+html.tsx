import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

// Fondo del color de la app para que no se vean bordes blancos o negros alrededor.
const globalCss = `
html, body { background-color: #0F172A; overscroll-behavior: none; }
body { -webkit-text-size-adjust: 100%; -webkit-tap-highlight-color: transparent; }
/* dvh = alto visible real en celulares (la barra de Safari sube y baja) */
#root { height: 100dvh; }
`;

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="es" style={{ backgroundColor: "#0F172A" }}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <meta name="theme-color" content="#0F172A" />
        <meta name="color-scheme" content="dark" />

        {/* Al agregar la app a la pantalla de inicio se abre a pantalla completa, sin barras del navegador. */}
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Gastos" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />

        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: globalCss }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
