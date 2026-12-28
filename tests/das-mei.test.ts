import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateDasMei,
  calculateInssCents,
  DAS_ACTIVITIES,
  DAS_MEI_YEARS,
  DAS_TAX_ITEMS,
  formatBrlFromCents,
  getAvailableDasYears,
  getBrazilDateParts,
  getLatestDasYear,
  MAX_VISIBLE_DAS_YEARS,
  resolveDasYearPolicy,
  TRUCKER_MODALITIES,
  type DasYearConfig,
} from "../src/lib/das-mei.ts";

/* ----------------------------- Exercício 2026 ----------------------------- */

test("[das-mei] 2026 MEI comum — Comércio", () => {
  const result = calculateDasMei({ year: 2026, activity: "comercio" });
  assert.equal(result.minimumWageCents, 162100);
  assert.equal(result.minimumWageFormatted, "R$ 1.621,00");
  assert.equal(result.inssCents, 8105);
  assert.equal(result.icmsCents, 100);
  assert.equal(result.issCents, 0);
  assert.equal(result.totalCents, 8205);
  assert.equal(result.inssFormatted, "R$ 81,05");
  assert.equal(result.icmsFormatted, "R$ 1,00");
  assert.equal(result.issFormatted, "R$ 0,00");
  assert.equal(result.totalFormatted, "R$ 82,05");
  assert.equal(result.truckerModality, null);
});

test("[das-mei] 2026 MEI comum — Serviço", () => {
  const result = calculateDasMei({ year: 2026, activity: "servico" });
  assert.equal(result.inssCents, 8105);
  assert.equal(result.icmsCents, 0);
  assert.equal(result.issCents, 500);
  assert.equal(result.totalCents, 8605);
  assert.equal(result.inssFormatted, "R$ 81,05");
  assert.equal(result.icmsFormatted, "R$ 0,00");
  assert.equal(result.issFormatted, "R$ 5,00");
  assert.equal(result.totalFormatted, "R$ 86,05");
});

test("[das-mei] 2026 MEI comum — Comércio e serviço", () => {
  const result = calculateDasMei({ year: 2026, activity: "comercio_servico" });
  assert.equal(result.inssCents, 8105);
  assert.equal(result.icmsCents, 100);
  assert.equal(result.issCents, 500);
  assert.equal(result.totalCents, 8705);
  assert.equal(result.inssFormatted, "R$ 81,05");
  assert.equal(result.icmsFormatted, "R$ 1,00");
  assert.equal(result.issFormatted, "R$ 5,00");
  assert.equal(result.totalFormatted, "R$ 87,05");
});

test("[das-mei] 2026 MEI caminhoneiro — Intermunicipal, interestadual ou internacional", () => {
  const result = calculateDasMei({
    year: 2026,
    activity: "mei_caminhoneiro",
    truckerModality: "intermunicipal_interestadual_internacional",
  });
  assert.equal(result.inssCents, 19452);
  assert.equal(result.icmsCents, 100);
  assert.equal(result.issCents, 0);
  assert.equal(result.totalCents, 19552);
  assert.equal(result.inssFormatted, "R$ 194,52");
  assert.equal(result.icmsFormatted, "R$ 1,00");
  assert.equal(result.issFormatted, "R$ 0,00");
  assert.equal(result.totalFormatted, "R$ 195,52");
});

test("[das-mei] 2026 MEI caminhoneiro — Municipal", () => {
  const result = calculateDasMei({
    year: 2026,
    activity: "mei_caminhoneiro",
    truckerModality: "municipal",
  });
  assert.equal(result.inssCents, 19452);
  assert.equal(result.icmsCents, 0);
  assert.equal(result.issCents, 500);
  assert.equal(result.totalCents, 19952);
  assert.equal(result.inssFormatted, "R$ 194,52");
  assert.equal(result.icmsFormatted, "R$ 0,00");
  assert.equal(result.issFormatted, "R$ 5,00");
  assert.equal(result.totalFormatted, "R$ 199,52");
});

test("[das-mei] 2026 MEI caminhoneiro — Produtos perigosos ou mudanças", () => {
  const result = calculateDasMei({
    year: 2026,
    activity: "mei_caminhoneiro",
    truckerModality: "produtos_perigosos_mudancas",
  });
  assert.equal(result.inssCents, 19452);
  assert.equal(result.icmsCents, 100);
  assert.equal(result.issCents, 500);
  assert.equal(result.totalCents, 20052);
  assert.equal(result.inssFormatted, "R$ 194,52");
  assert.equal(result.icmsFormatted, "R$ 1,00");
  assert.equal(result.issFormatted, "R$ 5,00");
  assert.equal(result.totalFormatted, "R$ 200,52");
});

/* ----------------------------- Exercício 2027 ----------------------------- */

test("[das-mei] 2027 MEI comum — Comércio", () => {
  const result = calculateDasMei({ year: 2027, activity: "comercio" });
  assert.equal(result.minimumWageCents, 174300);
  assert.equal(result.minimumWageFormatted, "R$ 1.743,00");
  assert.equal(result.inssCents, 8715);
  assert.equal(result.icmsCents, 100);
  assert.equal(result.issCents, 0);
  assert.equal(result.totalCents, 8815);
  assert.equal(result.inssFormatted, "R$ 87,15");
  assert.equal(result.icmsFormatted, "R$ 1,00");
  assert.equal(result.issFormatted, "R$ 0,00");
  assert.equal(result.totalFormatted, "R$ 88,15");
  assert.equal(result.truckerModality, null);
});

test("[das-mei] 2027 MEI comum — Serviço", () => {
  const result = calculateDasMei({ year: 2027, activity: "servico" });
  assert.equal(result.inssCents, 8715);
  assert.equal(result.icmsCents, 0);
  assert.equal(result.issCents, 500);
  assert.equal(result.totalCents, 9215);
  assert.equal(result.inssFormatted, "R$ 87,15");
  assert.equal(result.icmsFormatted, "R$ 0,00");
  assert.equal(result.issFormatted, "R$ 5,00");
  assert.equal(result.totalFormatted, "R$ 92,15");
});

test("[das-mei] 2027 MEI comum — Comércio e serviço", () => {
  const result = calculateDasMei({ year: 2027, activity: "comercio_servico" });
  assert.equal(result.inssCents, 8715);
  assert.equal(result.icmsCents, 100);
  assert.equal(result.issCents, 500);
  assert.equal(result.totalCents, 9315);
  assert.equal(result.inssFormatted, "R$ 87,15");
  assert.equal(result.icmsFormatted, "R$ 1,00");
  assert.equal(result.issFormatted, "R$ 5,00");
  assert.equal(result.totalFormatted, "R$ 93,15");
});

test("[das-mei] 2027 MEI caminhoneiro — Intermunicipal, interestadual ou internacional", () => {
  const result = calculateDasMei({
    year: 2027,
    activity: "mei_caminhoneiro",
    truckerModality: "intermunicipal_interestadual_internacional",
  });
  assert.equal(result.inssCents, 20916);
  assert.equal(result.icmsCents, 100);
  assert.equal(result.issCents, 0);
  assert.equal(result.totalCents, 21016);
  assert.equal(result.inssFormatted, "R$ 209,16");
  assert.equal(result.icmsFormatted, "R$ 1,00");
  assert.equal(result.issFormatted, "R$ 0,00");
  assert.equal(result.totalFormatted, "R$ 210,16");
});

test("[das-mei] 2027 MEI caminhoneiro — Municipal", () => {
  const result = calculateDasMei({
    year: 2027,
    activity: "mei_caminhoneiro",
    truckerModality: "municipal",
  });
  assert.equal(result.inssCents, 20916);
  assert.equal(result.icmsCents, 0);
  assert.equal(result.issCents, 500);
  assert.equal(result.totalCents, 21416);
  assert.equal(result.inssFormatted, "R$ 209,16");
  assert.equal(result.icmsFormatted, "R$ 0,00");
  assert.equal(result.issFormatted, "R$ 5,00");
  assert.equal(result.totalFormatted, "R$ 214,16");
});

test("[das-mei] 2027 MEI caminhoneiro — Produtos perigosos ou mudanças", () => {
  const result = calculateDasMei({
    year: 2027,
    activity: "mei_caminhoneiro",
    truckerModality: "produtos_perigosos_mudancas",
  });
  assert.equal(result.inssCents, 20916);
  assert.equal(result.icmsCents, 100);
  assert.equal(result.issCents, 500);
  assert.equal(result.totalCents, 21516);
  assert.equal(result.inssFormatted, "R$ 209,16");
  assert.equal(result.icmsFormatted, "R$ 1,00");
  assert.equal(result.issFormatted, "R$ 5,00");
  assert.equal(result.totalFormatted, "R$ 215,16");
});

/* ---------------- Política permanente de 5 exercícios --------------------- */

function createMultiYearFixture(years: number[]): DasYearConfig[] {
  return years.map((year, index) => ({
    year,
    minimumWageCents: 162100 + index * 10000,
    icmsCents: 100,
    issCents: 500,
    commonInssRateBp: 500,
    truckerInssRateBp: 1200,
  }));
}

test("[das-mei] política de 5 anos — tabela real em 2026 (pós-decreto 2027) e em 2027", () => {
  assert.equal(MAX_VISIBLE_DAS_YEARS, 5);
  assert.deepEqual(
    DAS_MEI_YEARS.map((y) => y.year),
    [2026, 2027],
  );
  assert.equal(getLatestDasYear().year, 2027);

  // Em 28/12/2026 (ano vigente = 2026), 2027 já foi decretado oficialmente em 23/12/2026:
  // seleção inicial permanece no ano vigente (2026) e 2027 já fica consultável.
  const late2026 = resolveDasYearPolicy({
    referenceYear: 2026,
    referenceDateIso: "2026-12-28",
  });
  assert.equal(late2026.defaultYear, 2026);
  assert.equal(late2026.isCurrentYearAvailable, true);
  assert.equal(late2026.missingCurrentYear, null);
  assert.deepEqual(
    late2026.visibleYears.map((y) => y.year),
    [2027, 2026],
  );

  // Em 2027 (ano vigente = 2027): seleção inicial muda automaticamente para 2027.
  const year2027 = resolveDasYearPolicy({
    referenceYear: 2027,
    referenceDateIso: "2027-01-01",
  });
  assert.equal(year2027.defaultYear, 2027);
  assert.equal(year2027.isCurrentYearAvailable, true);
  assert.equal(year2027.missingCurrentYear, null);
  assert.deepEqual(
    year2027.visibleYears.map((y) => y.year),
    [2027, 2026],
  );
});

test("[das-mei] política de 5 anos — simulação para 2027, 2030, 2031 e 2032 sem alterar relógio", () => {
  const fullHistory = createMultiYearFixture([
    2026, 2027, 2028, 2029, 2030, 2031, 2032,
  ]);

  // 2027: exibe 2027 e 2026 (nunca exibe 2028..2032 futuros)
  const sim2027 = resolveDasYearPolicy({
    referenceYear: 2027,
    years: fullHistory,
  });
  assert.equal(sim2027.defaultYear, 2027);
  assert.equal(sim2027.isCurrentYearAvailable, true);
  assert.deepEqual(
    sim2027.visibleYears.map((y) => y.year),
    [2027, 2026],
  );

  // 2030: exibe exatamente 5 exercícios (2030 a 2026)
  const sim2030 = resolveDasYearPolicy({
    referenceYear: 2030,
    years: fullHistory,
  });
  assert.equal(sim2030.defaultYear, 2030);
  assert.equal(sim2030.visibleYears.length, 5);
  assert.deepEqual(
    sim2030.visibleYears.map((y) => y.year),
    [2030, 2029, 2028, 2027, 2026],
  );

  // 2031: oculta 2026 automaticamente e exibe 2031 a 2027 (mantendo 2026 armazenado na fonte)
  const sim2031 = resolveDasYearPolicy({
    referenceYear: 2031,
    years: fullHistory,
  });
  assert.equal(sim2031.defaultYear, 2031);
  assert.equal(sim2031.visibleYears.length, 5);
  assert.deepEqual(
    sim2031.visibleYears.map((y) => y.year),
    [2031, 2030, 2029, 2028, 2027],
  );
  assert.equal(
    fullHistory.some((item) => item.year === 2026),
    true,
  );

  // 2032: oculta 2026 e 2027 automaticamente e exibe 2032 a 2028
  const sim2032 = resolveDasYearPolicy({
    referenceYear: 2032,
    years: fullHistory,
  });
  assert.equal(sim2032.defaultYear, 2032);
  assert.equal(sim2032.visibleYears.length, 5);
  assert.deepEqual(
    sim2032.visibleYears.map((y) => y.year),
    [2032, 2031, 2030, 2029, 2028],
  );

  // getAvailableDasYears respeita a janela quando referenceYear é informado
  assert.deepEqual(
    getAvailableDasYears(fullHistory, 2031).map((y) => y.year),
    [2031, 2030, 2029, 2028, 2027],
  );
});

test("[das-mei] política de 5 anos — exercício vigente não cadastrado nunca substitui silenciosamente nem lança erro", () => {
  // Simulação em 2028 quando apenas 2026 e 2027 estão cadastrados
  const sim2028Missing = resolveDasYearPolicy({
    referenceYear: 2028,
    years: DAS_MEI_YEARS,
  });
  assert.equal(sim2028Missing.isCurrentYearAvailable, false);
  assert.equal(sim2028Missing.missingCurrentYear, 2028);
  assert.equal(sim2028Missing.defaultYear, 2027);
  assert.deepEqual(
    sim2028Missing.visibleYears.map((y) => y.year),
    [2027, 2026],
  );

  // Tentativa explícita de calcular ano futuro não cadastrado lança erro explícito (sem estimativa)
  assert.throws(
    () => calculateDasMei({ year: 2028, activity: "comercio" }, DAS_MEI_YEARS),
    /Ano de referência 2028 não encontrado/,
  );

  // Simulação em 2032 com apenas 2026 e 2027 cadastrados (nenhum ano na janela [2028..2032])
  const sim2032EmptyWindow = resolveDasYearPolicy({
    referenceYear: 2032,
    years: DAS_MEI_YEARS,
  });
  assert.equal(sim2032EmptyWindow.isCurrentYearAvailable, false);
  assert.equal(sim2032EmptyWindow.missingCurrentYear, 2032);
  assert.equal(sim2032EmptyWindow.defaultYear, null);
  assert.deepEqual(sim2032EmptyWindow.visibleYears, []);
});

/* ---------------- Arredondamento, fuso e formatação ----------------------- */

test("[das-mei] soma das parcelas sempre igual ao total e arredondamento em centavos inteiros", () => {
  const yearsWithOddWage: DasYearConfig[] = [
    ...DAS_MEI_YEARS,
    {
      year: 2028,
      minimumWageCents: 173333, // R$ 1.733,33 -> 5% = 8666.65 -> 8667; 12% = 20799.96 -> 20800
      icmsCents: 100,
      issCents: 500,
      commonInssRateBp: 500,
      truckerInssRateBp: 1200,
    },
  ];

  assert.equal(calculateInssCents(173333, 500), 8667);
  assert.equal(calculateInssCents(173333, 1200), 20800);

  for (const yearCfg of yearsWithOddWage) {
    for (const activity of DAS_ACTIVITIES) {
      if (activity.id === "mei_caminhoneiro") {
        for (const modality of TRUCKER_MODALITIES) {
          const r = calculateDasMei(
            {
              year: yearCfg.year,
              activity: activity.id,
              truckerModality: modality.id,
            },
            yearsWithOddWage,
          );
          assert.equal(r.inssCents + r.icmsCents + r.issCents, r.totalCents);
        }
      } else {
        const r = calculateDasMei(
          { year: yearCfg.year, activity: activity.id },
          yearsWithOddWage,
        );
        assert.equal(r.inssCents + r.icmsCents + r.issCents, r.totalCents);
      }
    }
  }
});

test("[das-mei] fuso America/Sao_Paulo mantém virada de ano consistente entre SSR UTC e Brasil", () => {
  // 2027-01-01T01:30:00Z = 31/12/2026 às 22:30 em Brasília (ainda 2026!)
  const beforeBrazilNewYear = getBrazilDateParts(
    new Date("2027-01-01T01:30:00Z"),
  );
  assert.equal(beforeBrazilNewYear.year, 2026);
  assert.equal(beforeBrazilNewYear.isoDate, "2026-12-31");

  // 2027-01-01T03:05:00Z = 01/01/2027 às 00:05 em Brasília (já 2027!)
  const afterBrazilNewYear = getBrazilDateParts(
    new Date("2027-01-01T03:05:00Z"),
  );
  assert.equal(afterBrazilNewYear.year, 2027);
  assert.equal(afterBrazilNewYear.isoDate, "2027-01-01");
});

test("[das-mei] catálogo de opções, ordem dos tributos e formatação BRL determinística", () => {
  assert.deepEqual(
    DAS_ACTIVITIES.map((a) => a.label),
    ["Comércio", "Serviço", "Comércio e serviço", "MEI caminhoneiro"],
  );
  assert.deepEqual(
    TRUCKER_MODALITIES.map((m) => m.label),
    [
      "Intermunicipal, interestadual ou internacional",
      "Municipal",
      "Produtos perigosos ou mudanças",
    ],
  );
  assert.deepEqual(
    DAS_TAX_ITEMS.map((t) => t.label),
    ["INSS", "ICMS", "ISS"],
  );

  assert.equal(formatBrlFromCents(0), "R$ 0,00");
  assert.equal(formatBrlFromCents(100), "R$ 1,00");
  assert.equal(formatBrlFromCents(162100), "R$ 1.621,00");
  assert.equal(formatBrlFromCents(174300), "R$ 1.743,00");
  assert.equal(formatBrlFromCents(1000000), "R$ 10.000,00");
});
