import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { cookies, headers } from "next/headers";
import { BackgroundPhoto } from "@/components/BackgroundPhoto";
import { ErrorReporter } from "@/components/ErrorReporter";
import { RestoreLook } from "@/components/RestoreLook";
import { PhotoZoomProvider } from "@/components/ui/PhotoZoom";
import {
  BACKGROUND_COOKIE,
  BACKGROUND_STRENGTH_COOKIE,
  SURFACE_COOKIE,
  parseBackground,
  backgroundVars,
  parseBackgroundLevel,
  parseSurfaceLevel,
  surfaceAttr,
  surfaceVars,
} from "@/lib/background";
import { CUSTOM_COLOR, CUSTOM_COLOR_COOKIE, paletteFrom, parseHexColor } from "@/lib/custom-color";
import { COLOR_COOKIE, THEME_COOKIE, appleStatusBarStyle, parseColor, parseTheme, themeColorFor } from "@/lib/theme";
import { isNativeUA } from "@/lib/native-shell";
import { resolveSiteUrl } from "@/lib/site-metadata-url";
import "./globals.css";

const SITE_DESCRIPTION = "Marca tus hábitos, sube una foto cuando toca y lleva la cuenta entre amigos.";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** The theme cookie is read on the server, so the first paint already has the right colors. */
async function currentTheme() {
  return parseTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export async function generateMetadata(): Promise<Metadata> {
  const theme = await currentTheme();
  return {
    metadataBase: resolveSiteUrl(),
    title: { default: "Kizuna", template: "%s · Kizuna" },
    description: SITE_DESCRIPTION,
    openGraph: {
      type: "website",
      siteName: "Kizuna",
      locale: "es_CL",
      title: "Kizuna",
      description: SITE_DESCRIPTION,
    },
    twitter: {
      card: "summary_large_image",
      title: "Kizuna",
      description: SITE_DESCRIPTION,
    },
    applicationName: "Kizuna",
    appleWebApp: { capable: true, title: "Kizuna", statusBarStyle: appleStatusBarStyle(theme) },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await currentTheme();
  return {
    width: "device-width",
    themeColor: themeColorFor(theme),
    initialScale: 1,
    // the keyboard shrinks the layout viewport so fixed bottom buttons sit above it
    interactiveWidget: "resizes-content",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const theme = await currentTheme();
  const jar = await cookies();
  const color = parseColor(jar.get(COLOR_COOKIE)?.value);
  const background = parseBackground(jar.get(BACKGROUND_COOKIE)?.value);
  // a custom colour (Plus) carries its own palette as inline variables; the named one stays the fallback
  const custom = parseHexColor(jar.get(CUSTOM_COLOR_COOKIE)?.value);
  const surface = parseSurfaceLevel(jar.get(SURFACE_COOKIE)?.value);
  const native = isNativeUA((await headers()).get("user-agent"));
  return (
    <html
      lang="es"
      data-theme={theme}
      data-native={native ? "" : undefined}
      data-color={custom ? CUSTOM_COLOR : color}
      style={{ ...(custom ? paletteFrom(custom) : null), ...surfaceVars(surface), ...backgroundVars(parseBackgroundLevel(jar.get(BACKGROUND_STRENGTH_COOKIE)?.value)) } as React.CSSProperties}
      data-bg={background}
      data-surface={surfaceAttr(surface)}
      className={`${inter.variable} ${geistMono.variable}`}>
      <body className="antialiased">
        <ErrorReporter />
        <RestoreLook />
        {background === "foto" ? <BackgroundPhoto /> : null}
        <PhotoZoomProvider>{children}</PhotoZoomProvider>
      </body>
    </html>
  );
}
