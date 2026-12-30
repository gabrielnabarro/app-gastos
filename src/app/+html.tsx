import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

// Fondo del color de la app y pantalla completa, sin franjas alrededor.
const globalCss = `
html, body {
  width: 100%;
  height: 100%;
  margin: 0;
  background-color: #111724;
  overflow: hidden;
  overscroll-behavior: none;
}
body { -webkit-text-size-adjust: 100%; -webkit-tap-highlight-color: transparent; }
/* La app ocupa toda la pantalla (también bajo el indicador de inicio del iPhone). */
#root {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  height: auto;
}
`;

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="es" style={{ backgroundColor: "#111724" }}>
      <head>
        <meta charSet="utf-8" />
        <title>Mis Gastos</title>
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <meta name="theme-color" content="#111724" />
        <meta name="color-scheme" content="dark" />

        {/* Al agregar la app a la pantalla de inicio se abre a pantalla completa, sin barras del navegador. */}
        <link
          rel="icon"
          type="image/png"
          sizes="32x32"
          href="/favicon-32.png?v=20261230g2"
        />
        <link
          rel="shortcut icon"
          type="image/png"
          href="/favicon.png?v=20261230g2"
        />
        <link rel="icon" type="image/x-icon" href="/favicon.ico?v=20261230g2" />
        <link rel="manifest" href="/manifest.json?v=20261230g2" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=20261230g2" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Mis Gastos" />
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
