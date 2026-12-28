import { useEffect, useMemo, useRef, useState } from "react";
import { Info } from "lucide-react";
import {
  calculateDasMei,
  DAS_ACTIVITIES,
  DAS_TAX_ITEMS,
  DEFAULT_DAS_ACTIVITY,
  DEFAULT_TRUCKER_MODALITY,
  getBrazilDateParts,
  resolveDasYearPolicy,
  TRUCKER_MODALITIES,
  type DasActivityId,
  type DasTaxInfo,
  type TruckerModalityId,
} from "@/lib/das-mei";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function TaxInfoPopover({ item }: { item: DasTaxInfo }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinOnNextToggleRef = useRef(false);

  const clearCloseTimeout = () => {
    if (closeTimeoutRef.current !== null) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current !== null) {
        clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  const handleMouseEnter = (pointerType: string) => {
    if (pointerType !== "mouse") return;
    clearCloseTimeout();
    setOpen(true);
  };

  const handleMouseLeave = (pointerType: string) => {
    if (pointerType !== "mouse" || pinned) return;
    clearCloseTimeout();
    closeTimeoutRef.current = setTimeout(() => {
      setOpen(false);
      closeTimeoutRef.current = null;
    }, 120);
  };

  const handleTriggerPointerDown = (pointerType: string) => {
    if (pointerType === "mouse" && open && !pinned) {
      pinOnNextToggleRef.current = true;
    } else {
      pinOnNextToggleRef.current = false;
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    clearCloseTimeout();
    if (!nextOpen && pinOnNextToggleRef.current) {
      pinOnNextToggleRef.current = false;
      setPinned(true);
      setOpen(true);
      return;
    }
    pinOnNextToggleRef.current = false;
    setOpen(nextOpen);
    setPinned(nextOpen);
  };

  const handleEscapeKeyDown = () => {
    clearCloseTimeout();
    pinOnNextToggleRef.current = false;
    setOpen(false);
    setPinned(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Saiba mais sobre ${item.label}`}
          onPointerEnter={(e) => handleMouseEnter(e.pointerType)}
          onPointerLeave={(e) => handleMouseLeave(e.pointerType)}
          onPointerDown={(e) => handleTriggerPointerDown(e.pointerType)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-white/75 transition-colors hover:text-[#CBFF1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CBFF1F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000000] cursor-pointer"
        >
          <Info className="h-4 w-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        onPointerEnter={(e) => handleMouseEnter(e.pointerType)}
        onPointerLeave={(e) => handleMouseLeave(e.pointerType)}
        onEscapeKeyDown={handleEscapeKeyDown}
        className="w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-white/85 bg-[#000000] p-3.5 text-xs sm:text-[13px] leading-relaxed text-white shadow-lg font-['Poppins',sans-serif]"
      >
        <p className="font-bold text-[#CBFF1F] mb-1">{item.label}</p>
        <p className="text-white/95">{item.description}</p>
      </PopoverContent>
    </Popover>
  );
}

export function DasMeiCalculator() {
  const yearPolicy = useMemo(() => {
    const { year, isoDate } = getBrazilDateParts();
    return resolveDasYearPolicy({
      referenceYear: year,
      referenceDateIso: isoDate,
    });
  }, []);

  const availableYears = yearPolicy.visibleYears;

  const [selectedYear, setSelectedYear] = useState<number | null>(
    yearPolicy.defaultYear,
  );
  const [selectedActivity, setSelectedActivity] =
    useState<DasActivityId>(DEFAULT_DAS_ACTIVITY);
  const [selectedModality, setSelectedModality] = useState<TruckerModalityId>(
    DEFAULT_TRUCKER_MODALITY,
  );

  const isTrucker = selectedActivity === "mei_caminhoneiro";

  const result = useMemo(() => {
    if (selectedYear === null) return null;
    return calculateDasMei({
      year: selectedYear,
      activity: selectedActivity,
      truckerModality: isTrucker ? selectedModality : undefined,
    });
  }, [selectedYear, selectedActivity, isTrucker, selectedModality]);

  const breakdownRows = useMemo(
    () => [
      { info: DAS_TAX_ITEMS[0], formatted: result?.inssFormatted ?? "—" },
      { info: DAS_TAX_ITEMS[1], formatted: result?.icmsFormatted ?? "—" },
      { info: DAS_TAX_ITEMS[2], formatted: result?.issFormatted ?? "—" },
    ],
    [result],
  );

  const selectTriggerClassName =
    "min-h-12 h-auto w-full gap-2 whitespace-normal rounded-xl border border-white/85 bg-[#000000] px-4 py-3 text-left text-sm sm:text-[15px] font-medium text-white shadow-none transition-colors hover:border-[#CBFF1F] focus:outline-none focus:ring-2 focus:ring-[#CBFF1F] focus:ring-offset-2 focus:ring-offset-[#000000] [&>span]:line-clamp-none [&>span]:leading-snug [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-white [&>svg]:opacity-100";

  const selectContentClassName =
    "bg-[#000000] text-white border border-white/85 rounded-xl shadow-lg max-w-[calc(100vw-2rem)] font-['Poppins',sans-serif]";

  const selectItemClassName =
    "cursor-pointer rounded-lg py-2.5 pl-3 pr-9 text-sm sm:text-[15px] text-white whitespace-normal leading-snug focus:bg-[#CBFF1F] focus:text-[#000000] data-[highlighted]:bg-[#CBFF1F] data-[highlighted]:text-[#000000]";

  return (
    <section
      id="ferramenta"
      aria-labelledby="ferramenta-das-mei-heading"
      className="bg-[#000000] text-white py-20 sm:py-24 lg:py-32 font-['Poppins',sans-serif]"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mx-auto text-center mb-12 sm:mb-16">
          <span className="inline-block bg-[#CBFF1F] text-[#000000] text-xs font-bold uppercase tracking-wider px-4 sm:px-5 py-1.5 rounded-full mb-4 sm:mb-5 select-none">
            FERRAMENTA
          </span>
          <h2
            id="ferramenta-das-mei-heading"
            className="text-3xl sm:text-4xl md:text-[44px] font-extrabold text-white tracking-tight leading-[1.15]"
          >
            Calculadora do <span className="text-[#CBFF1F]">DAS MEI</span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-white/80 max-w-2xl mx-auto leading-relaxed">
            Simule o valor mensal do seu imposto e veja a composição do seu DAS.
          </p>
        </div>

        {/* Two Panels */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-stretch">
          {/* Left Panel — Faça a simulação */}
          <div className="rounded-2xl border border-white bg-[#000000] p-6 sm:p-8 flex flex-col justify-between min-w-0">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight mb-6">
                Faça a simulação
              </h3>

              <div className="space-y-5">
                {/* Field 1: Ano de referência */}
                <div className="space-y-2 text-left">
                  <label
                    htmlFor="das-year-select"
                    className="block text-sm font-semibold text-white text-left"
                  >
                    Ano de referência
                  </label>
                  <Select
                    value={selectedYear !== null ? String(selectedYear) : undefined}
                    onValueChange={(value) => setSelectedYear(Number(value))}
                    disabled={availableYears.length === 0}
                  >
                    <SelectTrigger
                      id="das-year-select"
                      aria-label="Ano de referência"
                      className={selectTriggerClassName}
                    >
                      <SelectValue placeholder="Nenhum exercício disponível" />
                    </SelectTrigger>
                    <SelectContent className={selectContentClassName}>
                      {availableYears.map((item) => (
                        <SelectItem
                          key={item.year}
                          value={String(item.year)}
                          className={selectItemClassName}
                        >
                          {item.year}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {!yearPolicy.isCurrentYearAvailable && (
                    <p
                      role="status"
                      data-testid="das-missing-year-notice"
                      className="mt-2 rounded-lg border border-white/25 bg-white/5 px-3 py-2 text-xs text-white/90 leading-relaxed"
                    >
                      {yearPolicy.defaultYear !== null
                        ? `Os parâmetros oficiais de ${yearPolicy.referenceYear} ainda não foram cadastrados. Exibindo o exercício oficial mais recente disponível (${yearPolicy.defaultYear}).`
                        : `Os parâmetros oficiais de ${yearPolicy.referenceYear} ainda não foram cadastrados.`}
                    </p>
                  )}
                </div>

                {/* Field 2: Atividade econômica */}
                <div className="space-y-2 text-left">
                  <label
                    htmlFor="das-activity-select"
                    className="block text-sm font-semibold text-white text-left"
                  >
                    Atividade econômica
                  </label>
                  <Select
                    value={selectedActivity}
                    onValueChange={(value) =>
                      setSelectedActivity(value as DasActivityId)
                    }
                    disabled={result === null}
                  >
                    <SelectTrigger
                      id="das-activity-select"
                      aria-label="Atividade econômica"
                      className={selectTriggerClassName}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={selectContentClassName}>
                      {DAS_ACTIVITIES.map((option) => (
                        <SelectItem
                          key={option.id}
                          value={option.id}
                          className={selectItemClassName}
                        >
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Field 3 (Conditional): Modalidade de transporte */}
                {isTrucker && (
                  <div className="space-y-2 text-left">
                    <label
                      htmlFor="das-modality-select"
                      className="block text-sm font-semibold text-white text-left"
                    >
                      Modalidade de transporte
                    </label>
                    <Select
                      value={selectedModality}
                      onValueChange={(value) =>
                        setSelectedModality(value as TruckerModalityId)
                      }
                      disabled={result === null}
                    >
                      <SelectTrigger
                        id="das-modality-select"
                        aria-label="Modalidade de transporte"
                        className={selectTriggerClassName}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className={selectContentClassName}>
                        {TRUCKER_MODALITIES.map((option) => (
                          <SelectItem
                            key={option.id}
                            value={option.id}
                            className={selectItemClassName}
                          >
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </div>

            {/* Dynamic Minimum Wage Note */}
            {result ? (
              <p
                data-testid="das-minimum-wage-note"
                className="mt-7 pt-5 border-t border-white/20 text-sm text-white leading-relaxed text-left"
              >
                O cálculo considera o salário mínimo federal de{" "}
                <span className="font-bold text-[#CBFF1F] whitespace-nowrap">
                  {result.minimumWageFormatted}
                </span>{" "}
                <span className="text-white">({result.year})</span>.
              </p>
            ) : (
              <p
                data-testid="das-minimum-wage-note"
                className="mt-7 pt-5 border-t border-white/20 text-sm text-white/80 leading-relaxed text-left"
              >
                Nenhum exercício oficial disponível na janela de consulta atual.
              </p>
            )}
          </div>

          {/* Right Panel — Resultado da simulação */}
          <div className="rounded-2xl border border-white bg-[#000000] p-6 sm:p-8 flex flex-col justify-between min-w-0">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight text-left">
                Resultado da simulação
              </h3>

              <div className="mt-6 text-left">
                <p className="text-sm font-medium text-white/80">
                  Valor mensal do DAS
                </p>
                <div
                  data-testid="das-total-value"
                  aria-live="polite"
                  aria-atomic="true"
                  className="mt-2 text-4xl sm:text-5xl font-extrabold text-[#CBFF1F] tracking-tight tabular-nums text-left leading-none"
                >
                  {result ? result.totalFormatted : "—"}
                </div>
              </div>
            </div>

            {/* Breakdown: INSS, ICMS, ISS */}
            <dl className="mt-8 sm:mt-10 pt-6 border-t border-white/20 divide-y divide-white/15">
              {breakdownRows.map(({ info, formatted }) => (
                <div
                  key={info.key}
                  className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <dt className="flex items-center gap-1.5 text-sm sm:text-[15px] font-semibold text-white">
                    <span>{info.label}</span>
                    <TaxInfoPopover item={info} />
                  </dt>
                  <dd
                    data-testid={`das-${info.key}-value`}
                    className="text-sm sm:text-base font-bold text-white tabular-nums text-right whitespace-nowrap"
                  >
                    {formatted}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
