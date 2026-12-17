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
  getLatestDasYear,
  TRUCKER_MODALITIES,
  type DasYearConfig,
} from "../src/lib/das-mei.ts";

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

test("[das-mei] soma das parcelas sempre igual ao total e arredondamento em centavos inteiros", () => {
  const yearsWithOddWage: DasYearConfig[] = [
    ...DAS_MEI_YEARS,
    {
      year: 2027,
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

test("[das-mei] seleção automática do ano mais recente e preservação histórica", () => {
  assert.deepEqual(
    DAS_MEI_YEARS.map((y) => y.year),
    [2026],
  );
  assert.equal(getLatestDasYear().year, 2026);

  const multiYearTable: DasYearConfig[] = [
    ...DAS_MEI_YEARS,
    {
      year: 2027,
      minimumWageCents: 175000,
      icmsCents: 100,
      issCents: 500,
      commonInssRateBp: 500,
      truckerInssRateBp: 1200,
    },
  ];

  assert.equal(getLatestDasYear(multiYearTable).year, 2027);
  assert.deepEqual(
    getAvailableDasYears(multiYearTable).map((y) => y.year),
    [2027, 2026],
  );

  // 2026 histórico permanece inalterado quando 2027 é incluído
  const calc2026 = calculateDasMei(
    { year: 2026, activity: "comercio" },
    multiYearTable,
  );
  const calc2027 = calculateDasMei(
    { year: 2027, activity: "comercio" },
    multiYearTable,
  );
  assert.equal(calc2026.totalFormatted, "R$ 82,05");
  assert.equal(calc2026.minimumWageFormatted, "R$ 1.621,00");
  assert.equal(calc2027.totalFormatted, "R$ 88,50");
  assert.equal(calc2027.minimumWageFormatted, "R$ 1.750,00");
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
  assert.equal(formatBrlFromCents(1000000), "R$ 10.000,00");
});
