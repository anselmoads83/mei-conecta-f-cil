import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Shield, SlidersHorizontal, X } from "lucide-react";
import {
  getCookieConsent,
  setCookieConsent,
  resolveConsentSaveOutcome,
  OPEN_PREFERENCES_EVENT,
  type CookieConsentStatus,
} from "@/lib/cookie-consent";

export function CookieConsentBanner() {
  const [isVisible, setIsVisible] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<CookieConsentStatus | null>(null);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [advertisingEnabled, setAdvertisingEnabled] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const bannerRef = useRef<HTMLDivElement | null>(null);

  // Inicialização segura após montagem no cliente (evita divergências de hidratação SSR)
  useEffect(() => {
    setIsMounted(true);
    const existing = getCookieConsent();
    if (existing) {
      setCurrentStatus(existing.status);
      setAnalyticsEnabled(existing.preferences.analytics);
      setAdvertisingEnabled(existing.preferences.advertising);
      setIsVisible(false);
    } else {
      setAnalyticsEnabled(false);
      setAdvertisingEnabled(false);
      setIsVisible(true);
    }

    const handleOpen = () => {
      const latest = getCookieConsent();
      setCurrentStatus(latest ? latest.status : null);
      setAnalyticsEnabled(latest ? latest.preferences.analytics : false);
      setAdvertisingEnabled(latest ? latest.preferences.advertising : false);
      setStorageError(null);
      setShowPreferences(true);
      setIsVisible(true);
    };

    window.addEventListener(OPEN_PREFERENCES_EVENT, handleOpen);
    return () => {
      window.removeEventListener(OPEN_PREFERENCES_EVENT, handleOpen);
    };
  }, []);

  const applySaveOutcome = useCallback(
    (result: ReturnType<typeof setCookieConsent>, intendedAdvertising: boolean) => {
      const outcome = resolveConsentSaveOutcome(result, intendedAdvertising);
      setCurrentStatus(outcome.displayedStatus);
      setAnalyticsEnabled(outcome.analyticsEnabled);
      setAdvertisingEnabled(outcome.advertisingEnabled);
      setStorageError(outcome.storageErrorMessage);
      if (outcome.shouldCloseBanner) {
        setShowPreferences(false);
        setIsVisible(false);
      }
    },
    []
  );

  const handleAcceptAll = useCallback(() => {
    const result = setCookieConsent("accepted");
    applySaveOutcome(result, true);
  }, [applySaveOutcome]);

  const handleRejectOptional = useCallback(() => {
    const result = setCookieConsent("rejected");
    applySaveOutcome(result, false);
  }, [applySaveOutcome]);

  const handleSavePreferences = useCallback(() => {
    const result = setCookieConsent({
      analytics: analyticsEnabled,
      advertising: advertisingEnabled,
    });
    applySaveOutcome(result, advertisingEnabled);
  }, [analyticsEnabled, advertisingEnabled, applySaveOutcome]);

  const handleDismissOnError = useCallback(() => {
    setShowPreferences(false);
    setIsVisible(false);
  }, []);

  // Não renderiza nada durante o SSR
  if (!isMounted || !isVisible) {
    return null;
  }

  const statusBadgeLabel =
    currentStatus === "accepted"
      ? "Opcionais Ativos"
      : currentStatus === "custom"
      ? "Personalizado"
      : "Opcionais Desativados";

  return (
    <aside
      ref={bannerRef}
      role="region"
      aria-label="Aviso de Privacidade e Cookies"
      className="fixed bottom-2.5 left-2.5 right-2.5 sm:right-auto sm:left-6 sm:bottom-6 sm:max-w-lg z-50 bg-[#000000] border border-white/20 rounded-xl sm:rounded-2xl p-3.5 sm:p-6 max-h-[85dvh] overflow-y-auto sm:max-h-none sm:overflow-visible shadow-2xl shadow-black/90 font-['Poppins',sans-serif] text-white animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="sm:flex sm:items-start sm:gap-3.5">
        {/* Ícone Minimalista de Privacidade (Desktop preservado) */}
        <div
          className="hidden sm:flex w-9 h-9 rounded-full bg-[#CBFF1F]/10 border border-[#CBFF1F]/30 items-center justify-center flex-shrink-0 text-[#CBFF1F] mt-0.5"
          aria-hidden="true"
        >
          <Shield className="w-5 h-5" />
        </div>

        <div className="flex-1 min-w-0">
          {/* Título Oficial (com ícone inline no mobile para liberar largura total ao texto) */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="flex sm:hidden w-6 h-6 rounded-full bg-[#CBFF1F]/10 border border-[#CBFF1F]/30 items-center justify-center flex-shrink-0 text-[#CBFF1F]"
                aria-hidden="true"
              >
                <Shield className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-sm sm:text-lg font-bold text-white tracking-tight leading-snug">
                Privacidade e Cookies
              </h2>
            </div>
            {currentStatus && !storageError && (
              <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-white/10 text-white/80 flex-shrink-0">
                {statusBadgeLabel}
              </span>
            )}
          </div>

          {/* Mensagem Resumida Exclusiva Mobile */}
          <p className="sm:hidden text-[11.5px] text-white/85 leading-[1.4] mt-1.5">
            Utilizamos cookies essenciais e, com sua autorização, cookies de análise e publicidade
            (Meta Pixel). Consulte nossa{" "}
            <Link
              to="/politica-de-privacidade"
              hash="privacidade"
              className="text-[#CBFF1F] underline underline-offset-2 hover:brightness-110 font-medium transition-colors"
            >
              Política de Privacidade e Cookies
            </Link>
            .
          </p>

          {/* Mensagem Oficial Desktop (preservada integralmente) */}
          <p className="hidden sm:block text-[13px] text-white/85 leading-relaxed mt-2">
            Utilizamos cookies necessários para o funcionamento do site e, somente com sua
            autorização, cookies opcionais de análise e de publicidade (incluindo o Meta Pixel,
            para mensurar conversões e campanhas sem compartilhar dados pessoais dos formulários).
            Saiba mais em nossa{" "}
            <Link
              to="/politica-de-privacidade"
              hash="privacidade"
              className="text-[#CBFF1F] underline underline-offset-2 hover:brightness-110 font-medium transition-colors"
            >
              Política de Privacidade e Cookies
            </Link>
            .
          </p>

          {/* Aviso claro em caso de falha de persistência no armazenamento */}
          {storageError && (
            <div
              role="alert"
              className="mt-2.5 sm:mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-2.5 sm:p-3 text-[11.5px] sm:text-xs text-amber-100 leading-relaxed flex items-start gap-2.5"
            >
              <AlertTriangle
                className="w-4 h-4 text-amber-300 flex-shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex-1 min-w-0">
                <p>{storageError}</p>
                <button
                  type="button"
                  onClick={handleDismissOnError}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-white/90 underline underline-offset-2 hover:text-[#CBFF1F] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#CBFF1F] rounded-sm"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                  <span>Fechar aviso e continuar navegando</span>
                </button>
              </div>
            </div>
          )}

          {/* Painel Granular de Preferências */}
          {showPreferences && (
            <div className="mt-2.5 sm:mt-3.5 space-y-2 sm:space-y-2.5 rounded-xl border border-white/15 bg-white/[0.04] p-2.5 sm:p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Necessários</p>
                  <p className="text-[11px] text-white/65 leading-snug">
                    Essenciais para segurança e funcionamento básico do site.
                  </p>
                </div>
                <span className="text-[10px] uppercase tracking-wider font-semibold text-[#CBFF1F] flex-shrink-0 mt-0.5">
                  Sempre ativo
                </span>
              </div>

              <label
                htmlFor="cookie-pref-analytics"
                className="flex items-start justify-between gap-3 pt-2 border-t border-white/10 cursor-pointer"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-white">Análise</span>
                  <span className="block text-[11px] text-white/65 leading-snug">
                    Ajuda a entender o desempenho e a navegação das páginas, quando utilizado.
                  </span>
                </div>
                <input
                  id="cookie-pref-analytics"
                  type="checkbox"
                  checked={analyticsEnabled}
                  onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-white/40 accent-[#CBFF1F] cursor-pointer flex-shrink-0"
                />
              </label>

              <label
                htmlFor="cookie-pref-advertising"
                className="flex items-start justify-between gap-3 pt-2 border-t border-white/10 cursor-pointer"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-white">
                    Publicidade (Meta Pixel)
                  </span>
                  <span className="block text-[11px] text-white/65 leading-snug">
                    Mensura visualizações, cliques no WhatsApp e envios concluídos sem enviar
                    dados pessoais dos formulários.
                  </span>
                </div>
                <input
                  id="cookie-pref-advertising"
                  type="checkbox"
                  checked={advertisingEnabled}
                  onChange={(e) => setAdvertisingEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-white/40 accent-[#CBFF1F] cursor-pointer flex-shrink-0"
                />
              </label>
            </div>
          )}

          {/* Ações do Painel — Mobile compacto */}
          <div className="mt-2.5 flex flex-col gap-1.5 sm:hidden">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleRejectOptional}
                className="min-h-[40px] px-2.5 py-2 rounded-full border border-white text-white hover:bg-white/10 font-bold text-[11.5px] leading-tight tracking-wide transition-all duration-200 flex items-center justify-center text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Rejeitar opcionais
              </button>

              <button
                type="button"
                onClick={handleAcceptAll}
                className="min-h-[40px] px-2.5 py-2 rounded-full bg-[#CBFF1F] text-black border border-[#CBFF1F] font-extrabold text-[11.5px] leading-tight tracking-wide transition-all duration-200 flex items-center justify-center text-center cursor-pointer hover:brightness-105 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CBFF1F]"
              >
                Aceitar todos
              </button>
            </div>

            <div className="flex justify-center">
              {showPreferences ? (
                <button
                  type="button"
                  onClick={handleSavePreferences}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-full border border-[#CBFF1F] text-[#CBFF1F] hover:bg-[#CBFF1F]/10 font-semibold text-xs tracking-wide transition-all duration-200 text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CBFF1F]"
                >
                  Salvar preferências
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPreferences(true)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[32px] px-3 py-1 rounded-full text-[11.5px] font-medium text-white/80 hover:text-[#CBFF1F] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#CBFF1F]"
                >
                  <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                  <span>Personalizar</span>
                </button>
              )}
            </div>
          </div>

          {/* Ações do Painel — Desktop (preservado integralmente) */}
          <div className="hidden sm:flex mt-4 pt-1 flex-row flex-wrap items-center justify-end gap-2">
            {/* Botão Secundário: Rejeitar opcionais */}
            <button
              type="button"
              onClick={handleRejectOptional}
              className="px-4 py-2.5 rounded-full border border-white text-white hover:bg-white/10 font-semibold text-[13px] tracking-wide transition-all duration-200 text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Rejeitar opcionais
            </button>

            {/* Botão Personalizar / Salvar preferências */}
            {showPreferences ? (
              <button
                type="button"
                onClick={handleSavePreferences}
                className="px-4 py-2.5 rounded-full border border-[#CBFF1F] text-[#CBFF1F] hover:bg-[#CBFF1F]/10 font-semibold text-[13px] tracking-wide transition-all duration-200 text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CBFF1F]"
              >
                Salvar preferências
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowPreferences(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-white/40 text-white/90 hover:border-white hover:bg-white/10 font-semibold text-[13px] tracking-wide transition-all duration-200 text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Personalizar</span>
              </button>
            )}

            {/* Botão Principal: Aceitar */}
            <button
              type="button"
              onClick={handleAcceptAll}
              className="px-5 py-2.5 rounded-full bg-[#CBFF1F] text-black font-extrabold text-[13px] tracking-wide transition-all duration-200 text-center cursor-pointer hover:brightness-105 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CBFF1F]"
            >
              Aceitar
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
