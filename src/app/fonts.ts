import localFont from "next/font/local";

// Fontes alojadas localmente (SIL OFL, ver src/fonts/*-OFL.txt).
// Subconjunto latino: cobre PT, EN, ES e o símbolo do euro.

export const fraunces = localFont({
  src: "../fonts/fraunces-latin-opsz-normal.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-fraunces",
});

export const manrope = localFont({
  src: "../fonts/manrope-latin-wght-normal.woff2",
  weight: "200 800",
  style: "normal",
  display: "swap",
  variable: "--font-manrope",
});
