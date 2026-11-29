import { describe, expect, it } from "vitest";
import { documentoSiba, ficheiroDat, localSiba, nomeSiba, validarHospede, type Boletim } from "@/checkin/dados";
import { PAISES_SIBA } from "@/content/siba-paises";
import { cifrar, decifrar } from "@/lib/cifra";
import { diaUtil, feriados, pascoa, somarDiasUteis } from "@/lib/feriados";

describe("feriados e dias úteis (prazo do SIBA)", () => {
  it("Páscoa e feriados móveis", () => {
    expect(pascoa(2026)).toBe("2026-04-05");
    expect(pascoa(2027)).toBe("2027-03-28");
    expect(pascoa(2028)).toBe("2028-04-16");
    const f = feriados(2026);
    expect(f.has("2026-04-03")).toBe(true); // Sexta-feira Santa
    expect(f.has("2026-06-04")).toBe(true); // Corpo de Deus
    expect(f.has("2026-02-17")).toBe(false); // Carnaval não é obrigatório
    expect(f.size).toBe(13);
  });

  it("três dias úteis saltam fins de semana e feriados", () => {
    // Sexta 4 Dez 2026: segunda 7, (terça 8 é feriado), quarta 9, quinta 10.
    expect(somarDiasUteis("2026-12-04", 3)).toBe("2026-12-10");
    // Quinta 2 Abr 2026: sexta 3 é Sexta-feira Santa → 6, 7, 8.
    expect(somarDiasUteis("2026-04-02", 3)).toBe("2026-04-08");
    // Com feriado municipal a 7 de Abril.
    expect(somarDiasUteis("2026-04-02", 3, "04-07")).toBe("2026-04-09");
    // Fim do ano: 31 Dez (quinta) → (1 Jan feriado) 4, 5, 6 Jan.
    expect(somarDiasUteis("2026-12-31", 3)).toBe("2027-01-06");
    expect(diaUtil("2026-12-05")).toBe(false); // sábado
  });
});

describe("normalização para o SIBA", () => {
  it("nomes: maiúsculas, mantém as letras portuguesas permitidas e translitera as outras", () => {
    expect(nomeSiba("João Gonçalves")).toBe("JOÃO GONÇALVES");
    expect(nomeSiba("  Müller-Lüdenscheidt  ")).toBe("MULLER-LUDENSCHEIDT");
    expect(nomeSiba("O’Brien")).toBe("O'BRIEN");
    // Ú é permitido; Ñ não (passa a N).
    expect(nomeSiba("Straße Øster Łukasz Núñez")).toBe("STRASSE OSTER LUKASZ NÚNEZ");
    expect(nomeSiba("王小明")).toBe("");
    expect(nomeSiba("A".repeat(60))).toHaveLength(40);
  });

  it("locais sem acentos (Alfabético Limitado) e documento só com letras e algarismos", () => {
    expect(localSiba("São Domingos, Mértola")).toBe("SAO DOMINGOS, MERTOLA");
    expect(documentoSiba(" ab 12-34 c ")).toBe("AB1234C");
    expect(documentoSiba("X".repeat(30))).toHaveLength(16);
  });

  it("valida a data de nascimento e os campos obrigatórios", () => {
    const base = {
      portugues: false as const,
      nacionalidade: "ESP",
      apelido: "García",
      nome: "Ana",
      dataNascimento: "1990-05-01",
      localNascimento: "",
      tipoDocumento: "P" as const,
      numeroDocumento: "AB123",
      paisEmissor: "ESP",
      paisResidencia: "ESP",
      localResidencia: "Madrid",
    };
    expect(validarHospede(base, "2026-11-28")).toEqual({
      ok: true,
      hospede: { ...base, apelido: "GARCÍA", nome: "ANA", localResidencia: "MADRID", numeroDocumento: "AB123" },
    });
    expect(validarHospede({ ...base, dataNascimento: "2026-11-28" }, "2026-11-28")).toEqual({ ok: false, campos: ["dataNascimento"] });
    expect(validarHospede({ ...base, apelido: "王", numeroDocumento: "--" }, "2026-11-28")).toEqual({ ok: false, campos: ["apelido", "numeroDocumento"] });
    expect(validarHospede({ portugues: true }, "2026-11-28")).toEqual({ ok: true, hospede: { portugues: true } });
  });
});

describe("ficheiro .DAT", () => {
  const unidade = {
    nif: "123456789",
    estabelecimento: 0,
    nome: "Casa 23",
    morada: "Rua de Teste, 23",
    localidade: "Mina de São Domingos",
    codigoPostal: "7750-171",
    telefone: "912 345 678",
    contacto: "Helder Teste",
    email: "dono@example.com",
  };
  const boletim: Boletim = {
    nacionalidade: "D",
    apelido: "MULLER",
    nome: "ANNA",
    dataNascimento: "1985-02-03",
    localNascimento: "",
    tipoDocumento: "P",
    numeroDocumento: "C01X00T47",
    paisEmissor: "D",
    paisResidencia: "D",
    localResidencia: "BERLIN",
  };

  it("cabeçalho, boletins e resumo, campos terminados em |, datas AAAAMMDD, CRLF", () => {
    const { nome, conteudo } = ficheiroDat(
      unidade,
      [
        { boletim, entrada: "2026-12-11", saida: null },
        { boletim: { ...boletim, apelido: "GONÇALVES", nome: "", nacionalidade: "BRA" }, entrada: "2026-12-11", saida: "2026-12-14" },
      ],
      7,
      "2026-12-11",
    );
    expect(nome).toBe("1234567890000007.DAT");
    const linhas = conteudo.toString("latin1").split("\r\n");
    expect(linhas.at(-1)).toBe("");
    expect(linhas.slice(0, -1)).toEqual([
      "0|BA03|123456789|00|CASA 23|RUA DE TESTE, 23|MINA DE SAO DOMINGOS|7750|171|912345678||HELDER TESTE|DONO@EXAMPLE.COM|",
      "1|MULLER|ANNA|D||19850203|C01X00T47|P|D|D|BERLIN|20261211||",
      "1|GONÇALVES||BRA||19850203|C01X00T47|P|D|D|BERLIN|20261211|20261214|",
      "9|00004|20261211|00007|",
    ]);
    // Latin-1: o Ç é um só byte.
    expect(conteudo.includes(Buffer.from([0xc7]))).toBe(true);
  });
});

describe("cifra dos dados do check-in", () => {
  it("decifra o que cifrou, com o mesmo contexto; cada cifra é diferente", () => {
    const a = cifrar('{"doc":"AB123"}', "checkin:1");
    const b = cifrar('{"doc":"AB123"}', "checkin:1");
    expect(a).not.toBe(b);
    expect(a).not.toContain("AB123");
    expect(decifrar(a, "checkin:1")).toBe('{"doc":"AB123"}');
  });

  it("recusa texto alterado ou de outra reserva", () => {
    const a = cifrar("dados", "checkin:1");
    expect(() => decifrar(a, "checkin:2")).toThrow();
    const alterado = a.slice(0, -2) + (a.endsWith("A") ? "BB" : "AA");
    expect(() => decifrar(alterado, "checkin:1")).toThrow();
    expect(() => decifrar("v2.xyz", "checkin:1")).toThrow();
  });
});

describe("tabela de países do SIBA", () => {
  it("208 países oficiais, códigos únicos, com nome em inglês e espanhol", () => {
    expect(PAISES_SIBA).toHaveLength(208);
    expect(new Set(PAISES_SIBA.map(([c]) => c)).size).toBe(208);
    expect(new Set(PAISES_SIBA.map(([, a]) => a)).size).toBe(208);
    expect(PAISES_SIBA.find(([, a]) => a === "DE")?.[0]).toBe("D");
    expect(PAISES_SIBA.find(([, a]) => a === "PT")?.[0]).toBe("PRT");
    for (const l of ["en", "es"]) {
      const nomes = new Intl.DisplayNames([l], { type: "region" });
      for (const [, a] of PAISES_SIBA) expect(nomes.of(a), a).not.toBe(a);
    }
  });
});
