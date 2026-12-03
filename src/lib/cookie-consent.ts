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

export type CookieConsentInput =
  | "accepted"
  | "rejected"
  | {
      analytics: boolean;
      advertising: boolean;
    };

export const CONSENT_STORAGE_KEY = "ad_cookie_consent";
export const CONSENT_VERSION = "2.0.0";
export const OPEN_PREFERENCES_EVENT = "ad_open_cookie_preferences";
export const CONSENT_CHANGED_EVENT = "ad_cookie_consent_changed";

function isValidPreferences(value: unknown): value is CookieConsentPreferences {
  if (!value || typeof value !== "object") return false;
  const prefs = value as Record<string, unknown>;
  return (
    prefs.necessary === true &&
    typeof prefs.analytics === "boolean" &&
    typeof prefs.advertising === "boolean"
  );
}

/**
 * Lê de forma segura a preferência de cookies gravada no localStorage.
 * Retorna null em SSR, em caso de bloqueio de storage ou se a versão salva
 * for anterior à CONSENT_VERSION atual (renovação obrigatória do consentimento).
 */
export function getCookieConsent(): CookieConsentRecord | null {
  if (typeof window === "undefined") {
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
      return parsed as unknown as CookieConsentRecord;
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
 */
export function setCookieConsent(
  input: CookieConsentInput
): CookieConsentRecord | null {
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

  const record: CookieConsentRecord = {
    status,
    preferences,
    version: CONSENT_VERSION,
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
    window.dispatchEvent(
      new CustomEvent(CONSENT_CHANGED_EVENT, { detail: record })
    );
    return record;
  } catch {
    return null;
  }
}

/**
 * Dispara evento customizado para reabrir o painel de consentimento.
 */
export function openCookiePreferencesModal(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_PREFERENCES_EVENT));
}
