import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

// Só em desenvolvimento: os emails que teriam sido enviados (EMAIL_TRANSPORTE=ficheiro).

export default function EmailsDesenvolvimento() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto flex max-w-[900px] flex-col gap-6 px-5 py-10">
      <h1 className="text-[34px]">Emails (desenvolvimento)</h1>
      <p className="text-texto-secundario">
        Nenhum email sai em desenvolvimento: ficam guardados em <code>{process.env.EMAIL_DIR || ".data/emails"}</code>.
      </p>
      <Suspense fallback={<p>…</p>}>
        <Lista />
      </Suspense>
    </main>
  );
}

async function Lista() {
  await connection();
  const dir = process.env.EMAIL_DIR || ".data/emails";
  // turbopackIgnore: página só de desenvolvimento; sem isto a compilação copiava o projecto inteiro para a imagem.
  const ficheiros = await readdir(/*turbopackIgnore: true*/ dir).catch(() => [] as string[]);
  const jsons = ficheiros.filter((f) => f.endsWith(".json")).sort().reverse().slice(0, 50);
  if (!jsons.length) return <p>Ainda não há emails.</p>;
  const emails = await Promise.all(
    jsons.map(async (f) => {
      const meta = JSON.parse(await readFile(path.join(/*turbopackIgnore: true*/ dir, f), "utf8")) as { para: string; assunto: string; tipo: string };
      const html = await readFile(path.join(/*turbopackIgnore: true*/ dir, f.replace(/\.json$/, ".html")), "utf8").catch(() => "");
      return { f, meta, html };
    }),
  );
  return (
    <ul className="flex flex-col gap-3">
      {emails.map(({ f, meta, html }) => (
        <li key={f} className="rounded-xl bg-white p-4">
          <details>
            <summary className="cursor-pointer">
              <strong>{meta.assunto}</strong>
              <br />
              <span className="text-sm text-texto-secundario">
                {meta.tipo} · para {meta.para} · {f.slice(0, 19).replace("T", " ")}
              </span>
            </summary>
            <iframe title={meta.assunto} srcDoc={html} sandbox="" className="mt-3 h-[600px] w-full rounded-md border border-areia" />
          </details>
        </li>
      ))}
    </ul>
  );
}
