export type CookieConsentStatus = "accepted" | "rejected" | "custom";

export interface CookieConsentPreferences {
  necessary: true;
  analytics: boolean;
  advertising: boolean;
}

export interface CookieConsentRecord {
  status: CookieConsentStatus;
  preferences: CookieConsentPreferences;
  version: string;
  updatedAt: string;
}

export interface CookieConsentSaveResult {
  record: CookieConsentRecord;
  persisted: boolean;
  revocationPersisted: boolean;
}

export interface ConsentBannerActionOutcome {
  shouldCloseBanner: boolean;
  displayedStatus: CookieConsentStatus | null;
  analyticsEnabled: boolean;
  advertisingEnabled: boolean;
  storageErrorMessage: string | null;
}

export type CookieConsentInput =
  | "accepted"
  | "rejected"
  | {
      analytics: boolean;
      advertising: boolean;
    };

export const CONSENT_STORAGE_KEY = "ad_cookie_consent";
export const CONSENT_REVOKED_STORAGE_KEY = "ad_cookie_consent_revoked";
export const CONSENT_REVOKED_COOKIE_NAME = "ad_cookie_consent_revoked";
export const CONSENT_VERSION = "2.0.0";
export const OPEN_PREFERENCES_EVENT = "ad_open_cookie_preferences";
export const CONSENT_CHANGED_EVENT = "ad_cookie_consent_changed";

// Estado efetivo da sessão atual — usado em conjunto com remoção de storage,
// marcador de revogação e verificação fail-closed de escrita em recarregamentos.
let inMemoryEffectiveConsent: CookieConsentRecord | null = null;

function isValidPreferences(value: unknown): value is CookieConsentPreferences {
  if (!value || typeof value !== "object") return false;
  const prefs = value as Record<string, unknown>;
  return (
    prefs.necessary === true &&
    typeof prefs.analytics === "boolean" &&
    typeof prefs.advertising === "boolean"
  );
}

function hasRevocationCookie(): boolean {
  if (typeof document === "undefined" || typeof document.cookie !== "string") {
    return false;
  }
  try {
    return document.cookie
      .split(";")
      .some((part) => part.trim() === `${CONSENT_REVOKED_COOKIE_NAME}=1`);
  } catch {
    return false;
  }
}

function setRevocationCookie(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const isHttps =
      typeof window !== "undefined" && window.location?.protocol === "https:";
    const secureAttr = isHttps ? "; Secure" : "";
    document.cookie = `${CONSENT_REVOKED_COOKIE_NAME}=1; path=/; max-age=31536000; SameSite=Lax${secureAttr}`;
    return hasRevocationCookie();
  } catch {
    return false;
  }
}

function clearRevocationCookie(): void {
  if (typeof document === "undefined") return;
  try {
    const isHttps =
      typeof window !== "undefined" && window.location?.protocol === "https:";
    const secureAttr = isHttps ? "; Secure" : "";
    document.cookie = `${CONSENT_REVOKED_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax${secureAttr}`;
  } catch {
    // Falha silenciosa segura
  }
}

function hasSessionRevocationMarker(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage?.getItem(CONSENT_REVOKED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function setSessionRevocationMarker(): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.sessionStorage?.setItem(CONSENT_REVOKED_STORAGE_KEY, "1");
    return window.sessionStorage?.getItem(CONSENT_REVOKED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function clearSessionRevocationMarker(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage?.removeItem(CONSENT_REVOKED_STORAGE_KEY);
  } catch {
    // Falha silenciosa segura
  }
}

function hasPersistedRevocationMarker(): boolean {
  return hasRevocationCookie() || hasSessionRevocationMarker();
}

function tryRemoveStoredConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    return window.localStorage.getItem(CONSENT_STORAGE_KEY) === null;
  } catch {
    return false;
  }
}

/**
 * Verifica se o localStorage aceita escrita na chave de consentimento (sem consumir cota extra).
 * Caso não aceite, não é possível garantir a persistência de uma revogação futura e qualquer
 * aceite publicitário antigo deve ser tratado como não confiável (fail-closed).
 */
function canPersistConsentValue(rawValue: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, rawValue);
    return true;
  } catch {
    return false;
  }
}

function dispatchConsentChanged(record: CookieConsentRecord): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(
      new CustomEvent(CONSENT_CHANGED_EVENT, { detail: record })
    );
  } catch {
    // Evita que falhas de despacho de evento prejudiquem a navegação
  }
}

/**
 * Lê de forma segura a preferência efetiva de cookies.
 * Fail-closed:
 * - Retorna null em SSR ou se a versão salva for anterior à CONSENT_VERSION.
 * - Se houver marcador de revogação (cookie/sessionStorage), invalida qualquer aceite antigo.
 * - Se o registro salvo conceder publicidade, valida se o localStorage permanece gravável;
 *   caso contrário, trata o aceite antigo como não confiável e exige nova autorização explícita.
 */
export function getCookieConsent(): CookieConsentRecord | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (inMemoryEffectiveConsent !== null) {
    return inMemoryEffectiveConsent;
  }

  if (hasPersistedRevocationMarker()) {
    tryRemoveStoredConsent();
    return null;
  }

  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      parsed &&
      parsed.version === CONSENT_VERSION &&
      (parsed.status === "accepted" ||
        parsed.status === "rejected" ||
        parsed.status === "custom") &&
      isValidPreferences(parsed.preferences) &&
      typeof parsed.updatedAt === "string"
    ) {
      const record = parsed as unknown as CookieConsentRecord;
      if (record.preferences.advertising && !canPersistConsentValue(raw)) {
        return null;
      }
      return record;
    }
    return null;
  } catch {
    // Falha silenciosa segura em caso de bloqueio de storage pelo navegador
    return null;
  }
}

/**
 * Verifica se há consentimento válido e ativo para cookies/scripts de publicidade (Meta Pixel).
 */
export function hasAdvertisingConsent(
  record?: CookieConsentRecord | null
): boolean {
  const resolved = record === undefined ? getCookieConsent() : record;
  return Boolean(
    resolved &&
      resolved.version === CONSENT_VERSION &&
      resolved.preferences.advertising === true
  );
}

/**
 * Verifica se há consentimento válido e ativo para cookies de análise.
 */
export function hasAnalyticsConsent(
  record?: CookieConsentRecord | null
): boolean {
  const resolved = record === undefined ? getCookieConsent() : record;
  return Boolean(
    resolved &&
      resolved.version === CONSENT_VERSION &&
      resolved.preferences.analytics === true
  );
}

/**
 * Grava a escolha do visitante (total, recusa ou granular por finalidade) com timestamp e versão.
 * Em caso de falha no localStorage.setItem:
 * - Aplica estado efetivo fail-closed (publicidade desativada).
 * - Tenta remover o aceite antigo do localStorage e grava marcadores de revogação (cookie/sessionStorage).
 * - Dispara CONSENT_CHANGED_EVENT para sincronizar imediatamente o Meta Pixel.
 * - Retorna `persisted: false` para que a UI comunique a falha sem confirmação falsa.
 */
export function setCookieConsent(
  input: CookieConsentInput
): CookieConsentSaveResult | null {
  if (typeof window === "undefined") {
    return null;
  }

  let preferences: CookieConsentPreferences;
  let status: CookieConsentStatus;

  if (input === "accepted") {
    preferences = { necessary: true, analytics: true, advertising: true };
    status = "accepted";
  } else if (input === "rejected") {
    preferences = { necessary: true, analytics: false, advertising: false };
    status = "rejected";
  } else {
    const analytics = Boolean(input.analytics);
    const advertising = Boolean(input.advertising);
    preferences = { necessary: true, analytics, advertising };
    if (analytics && advertising) {
      status = "accepted";
    } else if (!analytics && !advertising) {
      status = "rejected";
    } else {
      status = "custom";
    }
  }

  const updatedAt = new Date().toISOString();
  const desiredRecord: CookieConsentRecord = {
    status,
    preferences,
    version: CONSENT_VERSION,
    updatedAt,
  };

  try {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify(desiredRecord)
    );
    clearRevocationCookie();
    clearSessionRevocationMarker();
    inMemoryEffectiveConsent = desiredRecord;
    dispatchConsentChanged(desiredRecord);
    return {
      record: desiredRecord,
      persisted: true,
      revocationPersisted: true,
    };
  } catch {
    // Fail-closed: bloqueia opcionais/publicidade, tenta invalidar aceite anterior
    // e sincroniza imediatamente o Meta Pixel mesmo sem persistência em localStorage.
    const effectiveRecord: CookieConsentRecord = {
      status: "rejected",
      preferences: {
        necessary: true,
        analytics: false,
        advertising: false,
      },
      version: CONSENT_VERSION,
      updatedAt,
    };

    const removedStale = tryRemoveStoredConsent();
    const cookiePersisted = setRevocationCookie();
    const sessionPersisted = setSessionRevocationMarker();

    inMemoryEffectiveConsent = effectiveRecord;
    dispatchConsentChanged(effectiveRecord);

    return {
      record: effectiveRecord,
      persisted: false,
      revocationPersisted: removedStale || cookiePersisted || sessionPersisted,
    };
  }
}

/**
 * Resolve o estado visual do banner de cookies a partir do resultado da gravação,
 * garantindo ausência de confirmação falsa quando o armazenamento falha.
 */
export function resolveConsentSaveOutcome(
  saveResult: CookieConsentSaveResult | null,
  intendedAdvertising: boolean
): ConsentBannerActionOutcome {
  if (saveResult && saveResult.persisted) {
    return {
      shouldCloseBanner: true,
      displayedStatus: saveResult.record.status,
      analyticsEnabled: saveResult.record.preferences.analytics,
      advertisingEnabled: saveResult.record.preferences.advertising,
      storageErrorMessage: null,
    };
  }

  return {
    shouldCloseBanner: false,
    displayedStatus: null,
    analyticsEnabled: false,
    advertisingEnabled: false,
    storageErrorMessage: intendedAdvertising
      ? "Não foi possível salvar suas preferências no armazenamento do navegador. Por segurança, o rastreamento de publicidade (Meta Pixel) permanece desativado. Você pode tentar novamente ou fechar este aviso."
      : "Não foi possível salvar sua escolha no armazenamento do navegador, mas o rastreamento de publicidade (Meta Pixel) foi desativado e permanecerá bloqueado até uma nova autorização válida. Você pode tentar novamente ou fechar este aviso.",
  };
}

/**
 * Dispara evento customizado para reabrir o painel de consentimento.
 */
export function openCookiePreferencesModal(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_PREFERENCES_EVENT));
}

/**
 * Utilitário exclusivo para isolamento de estado e simulação de recarregamento em testes.
 */
export function resetCookieConsentStateForTests(): void {
  inMemoryEffectiveConsent = null;
}
