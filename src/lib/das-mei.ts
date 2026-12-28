export type DasActivityId =
  | "comercio"
  | "servico"
  | "comercio_servico"
  | "mei_caminhoneiro";

export type TruckerModalityId =
  | "intermunicipal_interestadual_internacional"
  | "municipal"
  | "produtos_perigosos_mudancas";

export type DasTaxKey = "inss" | "icms" | "iss";

export interface DasYearConfig {
  readonly year: number;
  readonly minimumWageCents: number;
  readonly icmsCents: number;
  readonly issCents: number;
  readonly commonInssRateBp: number;
  readonly truckerInssRateBp: number;
  /** Data oficial de publicação da norma no formato YYYY-MM-DD (opcional). */
  readonly publishedDate?: string;
  /** Referência normativa oficial do salário mínimo do exercício (opcional). */
  readonly legalReference?: string;
}

export interface DasActivityOption {
  readonly id: DasActivityId;
  readonly label: string;
}

export interface TruckerModalityOption {
  readonly id: TruckerModalityId;
  readonly label: string;
  readonly hasIcms: boolean;
  readonly hasIss: boolean;
}

export interface DasTaxInfo {
  readonly key: DasTaxKey;
  readonly label: string;
  readonly description: string;
}

export interface DasCalculationInput {
  readonly year: number;
  readonly activity: DasActivityId;
  readonly truckerModality?: TruckerModalityId;
}

export interface DasCalculationResult {
  readonly year: number;
  readonly minimumWageCents: number;
  readonly minimumWageFormatted: string;
  readonly activity: DasActivityId;
  readonly truckerModality: TruckerModalityId | null;
  readonly inssCents: number;
  readonly icmsCents: number;
  readonly issCents: number;
  readonly totalCents: number;
  readonly inssFormatted: string;
  readonly icmsFormatted: string;
  readonly issFormatted: string;
  readonly totalFormatted: string;
}

export interface DasYearPolicyOptions {
  /** Ano civil vigente utilizado como referência da janela de cinco exercícios. */
  readonly referenceYear: number;
  /** Data civil de referência no formato YYYY-MM-DD para liberar exercício seguinte já decretado oficialmente. */
  readonly referenceDateIso?: string;
  /** Tabela completa de exercícios oficiais cadastrados. */
  readonly years?: readonly DasYearConfig[];
  /** Limite máximo de exercícios exibidos (padrão permanente: 5). */
  readonly maxVisibleYears?: number;
}

export interface DasYearPolicyResolution {
  readonly referenceYear: number;
  readonly minWindowYear: number;
  readonly visibleYears: readonly DasYearConfig[];
  readonly defaultYear: number | null;
  readonly isCurrentYearAvailable: boolean;
  readonly missingCurrentYear: number | null;
}

/** Limite permanente de exercícios exibidos: ano vigente + 4 anteriores. */
export const MAX_VISIBLE_DAS_YEARS = 5;

/**
 * Tabela histórica anual oficial do DAS MEI.
 * Novos exercícios devem ser acrescentados nesta lista preservando os exercícios anteriores.
 * Exercícios mais antigos que a janela de 5 anos permanecem armazenados aqui e são ocultados
 * automaticamente das opções pela política permanente de histórico.
 *
 * Referência 2026:
 * - Salário mínimo federal: R$ 1.621,00 (Decreto nº 12.797/2025)
 * - INSS MEI comum: 5% (500 bps) — LC nº 123/2006, art. 18-A
 * - INSS MEI caminhoneiro: 12% (1200 bps) — LC nº 123/2006, art. 18-F e Resolução CGSN nº 140/2018 (Anexo XI, Tabela B)
 * - ICMS fixo: R$ 1,00 (100 centavos)
 * - ISS fixo: R$ 5,00 (500 centavos)
 *
 * Referência 2027:
 * - Salário mínimo federal: R$ 1.743,00, vigência a partir de 01/01/2027 (Decreto nº 13.219, de 23/12/2026)
 * - INSS MEI comum: 5% = R$ 87,15 | INSS MEI caminhoneiro: 12% = R$ 209,16
 * - ICMS fixo: R$ 1,00 (100 centavos) | ISS fixo: R$ 5,00 (500 centavos)
 */
export const DAS_MEI_YEARS: readonly DasYearConfig[] = [
  {
    year: 2026,
    minimumWageCents: 162100,
    icmsCents: 100,
    issCents: 500,
    commonInssRateBp: 500,
    truckerInssRateBp: 1200,
    publishedDate: "2025-12-23",
    legalReference: "Decreto nº 12.797/2025",
  },
  {
    year: 2027,
    minimumWageCents: 174300,
    icmsCents: 100,
    issCents: 500,
    commonInssRateBp: 500,
    truckerInssRateBp: 1200,
    publishedDate: "2026-12-23",
    legalReference: "Decreto nº 13.219/2026",
  },
];

export const DAS_ACTIVITIES: readonly DasActivityOption[] = [
  { id: "comercio", label: "Comércio" },
  { id: "servico", label: "Serviço" },
  { id: "comercio_servico", label: "Comércio e serviço" },
  { id: "mei_caminhoneiro", label: "MEI caminhoneiro" },
];

/**
 * Classificação tributária oficial do MEI Caminhoneiro conforme
 * Tabela B do Anexo XI da Resolução CGSN nº 140/2018 (Resolução CGSN nº 165/2022):
 * - Intermunicipal, interestadual ou internacional (CNAE 4930-2/02): ICMS Sim, ISS Não
 * - Municipal (CNAE 4930-2/01): ICMS Não, ISS Sim
 * - Produtos perigosos ou mudanças (CNAEs 4930-2/03 e 4930-2/04): ICMS Sim, ISS Sim
 */
export const TRUCKER_MODALITIES: readonly TruckerModalityOption[] = [
  {
    id: "intermunicipal_interestadual_internacional",
    label: "Intermunicipal, interestadual ou internacional",
    hasIcms: true,
    hasIss: false,
  },
  {
    id: "municipal",
    label: "Municipal",
    hasIcms: false,
    hasIss: true,
  },
  {
    id: "produtos_perigosos_mudancas",
    label: "Produtos perigosos ou mudanças",
    hasIcms: true,
    hasIss: true,
  },
];

export const DEFAULT_DAS_ACTIVITY: DasActivityId = "comercio";
export const DEFAULT_TRUCKER_MODALITY: TruckerModalityId =
  "intermunicipal_interestadual_internacional";

export const DAS_TAX_ITEMS: readonly DasTaxInfo[] = [
  {
    key: "inss",
    label: "INSS",
    description:
      "Instituto Nacional do Seguro Social — contribuição previdenciária federal.",
  },
  {
    key: "icms",
    label: "ICMS",
    description:
      "Imposto sobre Circulação de Mercadorias e Serviços — imposto estadual.",
  },
  {
    key: "iss",
    label: "ISS",
    description:
      "Imposto Sobre Serviços de Qualquer Natureza — imposto municipal.",
  },
];

/**
 * Obtém o ano e a data civil (YYYY-MM-DD) no fuso oficial de Brasília (America/Sao_Paulo),
 * garantindo consistência entre SSR (servidor) e hidratação no navegador.
 */
export function getBrazilDateParts(now: Date = new Date()): {
  year: number;
  isoDate: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const yearStr = parts.find((p) => p.type === "year")?.value;
  const monthStr = parts.find((p) => p.type === "month")?.value ?? "01";
  const dayStr = parts.find((p) => p.type === "day")?.value ?? "01";
  const year = yearStr ? Number(yearStr) : now.getUTCFullYear();

  return {
    year,
    isoDate: `${String(year).padStart(4, "0")}-${monthStr}-${dayStr}`,
  };
}

/**
 * Resolve os exercícios visíveis e a seleção inicial segundo a política permanente
 * de histórico de cinco exercícios (ano vigente + 4 anteriores):
 *
 * - Exibe no máximo `maxVisibleYears` (5) exercícios oficiais cadastrados.
 * - Oculta automaticamente exercícios mais antigos que `referenceYear - (maxVisibleYears - 1)`.
 * - Nunca fabrica nem estima valores para exercícios futuros não cadastrados.
 * - Permite exibir o exercício imediatamente seguinte (`referenceYear + 1`) somente quando
 *   já houver norma oficial publicada (`publishedDate <= referenceDateIso`), mantendo a
 *   seleção inicial no ano vigente (`referenceYear`) até a virada oficial do ano.
 * - Se o ano vigente ainda não estiver cadastrado, sinaliza explicitamente
 *   (`isCurrentYearAvailable: false`, `missingCurrentYear: referenceYear`) e seleciona de
 *   forma segura o exercício oficial mais recente disponível na janela (ou `null` se nenhum).
 */
export function resolveDasYearPolicy(
  options: DasYearPolicyOptions,
): DasYearPolicyResolution {
  const {
    referenceYear,
    referenceDateIso,
    years = DAS_MEI_YEARS,
    maxVisibleYears = MAX_VISIBLE_DAS_YEARS,
  } = options;

  const limit = Math.max(1, Math.floor(maxVisibleYears));
  const minWindowYear = referenceYear - (limit - 1);

  const uniqueByYear = new Map<number, DasYearConfig>();
  for (const item of years) {
    uniqueByYear.set(item.year, item);
  }

  const eligible = [...uniqueByYear.values()]
    .filter((item) => {
      if (item.year < minWindowYear) return false;
      if (item.year <= referenceYear) return true;
      if (
        item.year === referenceYear + 1 &&
        Boolean(referenceDateIso) &&
        Boolean(item.publishedDate) &&
        item.publishedDate! <= referenceDateIso!
      ) {
        return true;
      }
      return false;
    })
    .sort((a, b) => b.year - a.year)
    .slice(0, limit);

  const currentYearConfig = eligible.find((item) => item.year === referenceYear);
  const isCurrentYearAvailable = Boolean(currentYearConfig);

  let defaultYear: number | null = null;
  if (currentYearConfig) {
    defaultYear = currentYearConfig.year;
  } else {
    const latestPastOrCurrent = eligible.find((item) => item.year <= referenceYear);
    defaultYear = latestPastOrCurrent?.year ?? eligible[0]?.year ?? null;
  }

  return {
    referenceYear,
    minWindowYear,
    visibleYears: eligible,
    defaultYear,
    isCurrentYearAvailable,
    missingCurrentYear: isCurrentYearAvailable ? null : referenceYear,
  };
}

/**
 * Retorna os anos cadastrados ordenados do mais recente para o mais antigo.
 * Quando `referenceYear` é informado, aplica a política permanente de cinco exercícios.
 */
export function getAvailableDasYears(
  years: readonly DasYearConfig[] = DAS_MEI_YEARS,
  referenceYear?: number,
  referenceDateIso?: string,
): DasYearConfig[] {
  if (typeof referenceYear === "number") {
    return [
      ...resolveDasYearPolicy({
        referenceYear,
        referenceDateIso,
        years,
      }).visibleYears,
    ];
  }
  return [...years].sort((a, b) => b.year - a.year);
}

/**
 * Retorna a configuração do ano mais recente disponível.
 */
export function getLatestDasYear(
  years: readonly DasYearConfig[] = DAS_MEI_YEARS,
): DasYearConfig {
  const ordered = getAvailableDasYears(years);
  if (ordered.length === 0) {
    throw new Error("Nenhum ano de referência configurado para o DAS MEI.");
  }
  return ordered[0];
}

/**
 * Busca a configuração histórica de um ano específico.
 */
export function getDasYearConfig(
  year: number,
  years: readonly DasYearConfig[] = DAS_MEI_YEARS,
): DasYearConfig {
  const config = years.find((item) => item.year === year);
  if (!config) {
    throw new Error(`Ano de referência ${year} não encontrado na tabela do DAS MEI.`);
  }
  return config;
}

/**
 * Formata centavos inteiros em moeda brasileira de forma 100% determinística
 * (sem variações de espaço não-quebrável/ICU entre Node SSR e navegadores).
 */
export function formatBrlFromCents(cents: number): string {
  if (!Number.isFinite(cents)) {
    throw new Error("Valor em centavos inválido para formatação.");
  }
  const safeCents = Math.round(cents);
  const isNegative = safeCents < 0;
  const absCents = Math.abs(safeCents);
  const reais = Math.floor(absCents / 100);
  const centavos = absCents % 100;
  const reaisFormatted = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const centavosFormatted = String(centavos).padStart(2, "0");
  return `${isNegative ? "-" : ""}R$ ${reaisFormatted},${centavosFormatted}`;
}

/**
 * Calcula a parcela de INSS em centavos inteiros usando taxa em basis points
 * (ex.: 500 bps = 5%, 1200 bps = 12%), com arredondamento padrão para o centavo mais próximo.
 */
export function calculateInssCents(minimumWageCents: number, rateBp: number): number {
  return Math.round((minimumWageCents * rateBp) / 10000);
}

/**
 * Calcula a composição mensal ordinária do DAS MEI em centavos inteiros.
 */
export function calculateDasMei(
  input: DasCalculationInput,
  years: readonly DasYearConfig[] = DAS_MEI_YEARS,
): DasCalculationResult {
  const yearConfig = getDasYearConfig(input.year, years);

  let inssCents: number;
  let icmsCents = 0;
  let issCents = 0;
  let resolvedModality: TruckerModalityId | null = null;

  if (input.activity === "mei_caminhoneiro") {
    const modalityId = input.truckerModality ?? DEFAULT_TRUCKER_MODALITY;
    const modality = TRUCKER_MODALITIES.find((item) => item.id === modalityId);
    if (!modality) {
      throw new Error(`Modalidade de transporte inválida: ${modalityId}`);
    }
    resolvedModality = modality.id;
    inssCents = calculateInssCents(
      yearConfig.minimumWageCents,
      yearConfig.truckerInssRateBp,
    );
    icmsCents = modality.hasIcms ? yearConfig.icmsCents : 0;
    issCents = modality.hasIss ? yearConfig.issCents : 0;
  } else {
    inssCents = calculateInssCents(
      yearConfig.minimumWageCents,
      yearConfig.commonInssRateBp,
    );
    if (input.activity === "comercio") {
      icmsCents = yearConfig.icmsCents;
      issCents = 0;
    } else if (input.activity === "servico") {
      icmsCents = 0;
      issCents = yearConfig.issCents;
    } else {
      icmsCents = yearConfig.icmsCents;
      issCents = yearConfig.issCents;
    }
  }

  const totalCents = inssCents + icmsCents + issCents;

  return {
    year: yearConfig.year,
    minimumWageCents: yearConfig.minimumWageCents,
    minimumWageFormatted: formatBrlFromCents(yearConfig.minimumWageCents),
    activity: input.activity,
    truckerModality: resolvedModality,
    inssCents,
    icmsCents,
    issCents,
    totalCents,
    inssFormatted: formatBrlFromCents(inssCents),
    icmsFormatted: formatBrlFromCents(icmsCents),
    issFormatted: formatBrlFromCents(issCents),
    totalFormatted: formatBrlFromCents(totalCents),
  };
}
