import { getTranslations } from "next-intl/server";
import mapa from "@/content/mapa.gerado.json";

// Mapa ilustrado da zona (gerado por `pnpm mapa` a partir do OpenStreetMap, nas cores do site).
// Imagem fixa servida pelo próprio site; sem marcação da casa (a morada só segue depois do pagamento).

const HALO = "[text-shadow:0_0_3px_#f7f5f0,0_0_6px_#f7f5f0,0_0_10px_#f7f5f0]";

export async function MapaZona() {
  const t = await getTranslations("OndeFica");
  const rotulo = (id: string) => mapa.rotulos.find((r) => r.id === id)!;
  const posicao = (id: string) => ({ left: `${rotulo(id).x}%`, top: `${rotulo(id).y}%` });

  return (
    <figure className="flex flex-col gap-1.5">
      <div className="relative aspect-[3/2] overflow-hidden rounded-xl bg-areia-clara" data-mapa>
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG fixo e leve; não precisa de optimização */}
        <img
          src={mapa.ficheiro}
          alt={t("mapaAlt")}
          width={mapa.largura}
          height={mapa.altura}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full"
        />
        {/* Rótulos em texto (com as letras do site); a descrição do mapa já os inclui, por isso ficam escondidos dos leitores de ecrã. */}
        <div aria-hidden="true">
          <span
            style={posicao("aldeia")}
            className={`absolute -translate-x-1/2 -translate-y-1/2 font-heading text-[15px] leading-tight font-medium whitespace-nowrap text-carvao sm:text-xl ${HALO}`}
          >
            {t("rotuloAldeia")}
          </span>
          <span
            style={posicao("tapadaGrande")}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-xs leading-tight whitespace-nowrap text-carvao sm:text-sm ${HALO}`}
          >
            <span className="font-semibold">{t("rotuloTapadaGrande")}</span>
            <span>{t("rotuloPraia")}</span>
          </span>
          <span
            style={posicao("achadaGamo")}
            className={`absolute -translate-x-1/2 -translate-y-1/2 text-xs font-semibold whitespace-nowrap text-carvao sm:text-sm ${HALO}`}
          >
            {t("rotuloAchadaGamo")}
          </span>
        </div>
      </div>
      <figcaption className="text-xs text-texto-secundario">
        {t.rich("atribuicao", {
          osm: (texto) => (
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="text-texto-secundario">
              {texto}
              <span className="sr-only"> {t("novoSeparador")}</span>
            </a>
          ),
        })}
      </figcaption>
    </figure>
  );
}
