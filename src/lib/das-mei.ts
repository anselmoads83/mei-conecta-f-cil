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

/**
 * Tabela histórica anual do DAS MEI.
 * Novos anos (ex.: 2027+) devem ser acrescentados nesta lista preservando os anos anteriores.
 *
 * Referência 2026:
 * - Salário mínimo federal: R$ 1.621,00 (Decreto nº 12.797/2025)
 * - INSS MEI comum: 5% (500 bps) — LC nº 123/2006, art. 18-A
 * - INSS MEI caminhoneiro: 12% (1200 bps) — LC nº 123/2006, art. 18-F e Resolução CGSN nº 140/2018 (Anexo XI, Tabela B)
 * - ICMS fixo: R$ 1,00 (100 centavos)
 * - ISS fixo: R$ 5,00 (500 centavos)
 */
export const DAS_MEI_YEARS: readonly DasYearConfig[] = [
  {
    year: 2026,
    minimumWageCents: 162100,
    icmsCents: 100,
    issCents: 500,
    commonInssRateBp: 500,
    truckerInssRateBp: 1200,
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
 * Retorna os anos disponíveis ordenados do mais recente para o mais antigo.
 */
export function getAvailableDasYears(
  years: readonly DasYearConfig[] = DAS_MEI_YEARS,
): DasYearConfig[] {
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
