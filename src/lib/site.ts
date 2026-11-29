// Endereço público do site (SITE_URL). Lido também durante `next build`, porque as páginas
// estáticas levam os endereços canónicos e hreflang já escritos. No Docker é passado na compilação.

export function siteUrl(): string {
  const valor = process.env.SITE_URL;
  if (!valor || !/^https?:\/\/[^/]+$/.test(valor)) {
    throw new Error("SITE_URL em falta ou inválido (ex.: https://casa23.pt, sem barra no fim)");
  }
  return valor;
}
