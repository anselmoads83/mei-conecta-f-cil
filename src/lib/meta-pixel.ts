import {
  getCookieConsent,
  hasAdvertisingConsent,
  type CookieConsentRecord,
} from "./cookie-consent.ts";

export const META_PIXEL_ID = "2239132470371354";
export const META_PIXEL_SCRIPT_ID = "meta-pixel-fbevents";
export const META_PIXEL_SCRIPT_SRC = "https://connect.facebook.net/en_US/fbevents.js";

export type MetaLeadFormType = "mei_360" | "fale_conosco";

export type WhatsAppClickPlacement =
  | "header_desktop"
  | "header_mobile"
  | "services_cta"
  | "plans_card"
  | "final_cta"
  | "footer_contact"
  | "footer_social"
  | "floating_button"
  | "mei360_fallback"
  | "contact_form_fallback";

export interface MetaFbqFunction {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  push?: MetaFbqFunction;
  loaded?: boolean;
  version?: string;
}

declare global {
  interface Window {
    fbq?: MetaFbqFunction;
    _fbq?: MetaFbqFunction;
  }
}

const LEAD_EVENT_PARAMS: Record<
  MetaLeadFormType,
  { content_name: string; content_category: MetaLeadFormType }
> = {
  mei_360: {
    content_name: "MEI 360",
    content_category: "mei_360",
  },
  fale_conosco: {
    content_name: "Fale Conosco",
    content_category: "fale_conosco",
  },
};

let pixelInitialized = false;
let advertisingConsentActive = false;
let lastTrackedPageViewKey: string | null = null;

function isBrowserEnvironment(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

function ensureFbqStubAndScript(): void {
  if (!isBrowserEnvironment()) return;

  if (typeof window.fbq !== "function") {
    const fbqStub: MetaFbqFunction = function (...args: unknown[]) {
      if (fbqStub.callMethod) {
        fbqStub.callMethod(...args);
      } else {
        fbqStub.queue?.push(args);
      }
    };
    fbqStub.push = fbqStub;
    fbqStub.loaded = true;
    fbqStub.version = "2.0";
    fbqStub.queue = [];
    window.fbq = fbqStub;
    if (!window._fbq) {
      window._fbq = fbqStub;
    }
  }

  if (!document.getElementById(META_PIXEL_SCRIPT_ID)) {
    const script = document.createElement("script");
    script.id = META_PIXEL_SCRIPT_ID;
    script.async = true;
    script.src = META_PIXEL_SCRIPT_SRC;

    const firstScript = document.getElementsByTagName("script")[0];
    if (firstScript && firstScript.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else if (document.head) {
      document.head.appendChild(script);
    }
  }
}

function canDispatchEvent(): boolean {
  if (!isBrowserEnvironment()) return false;
  if (!pixelInitialized || !advertisingConsentActive) return false;
  if (!hasAdvertisingConsent(getCookieConsent())) {
    advertisingConsentActive = false;
    if (typeof window.fbq === "function") {
      try {
        window.fbq("consent", "revoke");
      } catch {
        // Ignora falha silenciosa de script externo
      }
    }
    return false;
  }
  return typeof window.fbq === "function";
}

/**
 * Sincroniza o estado do Meta Pixel com o consentimento de publicidade atual.
 * - Antes do aceite ou em caso de recusa: não cria stub, não injeta script e não dispara eventos.
 * - No aceite: injeta fbevents.js uma única vez, desativa autoConfig (sem correspondência avançada)
 *   e inicializa o Pixel sem dados pessoais.
 * - Na revogação: interrompe imediatamente eventos futuros e envia `consent: revoke` se já inicializado.
 */
export function syncMetaPixelConsent(consent: CookieConsentRecord | null): boolean {
  if (!isBrowserEnvironment()) return false;

  const allowed = hasAdvertisingConsent(consent);
  if (!allowed) {
    advertisingConsentActive = false;
    if (pixelInitialized && typeof window.fbq === "function") {
      try {
        window.fbq("consent", "revoke");
      } catch {
        // Ignora falha silenciosa de script externo
      }
    }
    return false;
  }

  advertisingConsentActive = true;

  if (!pixelInitialized) {
    ensureFbqStubAndScript();
    if (typeof window.fbq === "function") {
      try {
        // Desativa coleta automática de campos/correspondência avançada automática
        window.fbq("set", "autoConfig", false, META_PIXEL_ID);
        window.fbq("consent", "grant");
        window.fbq("init", META_PIXEL_ID);
        pixelInitialized = true;
      } catch {
        return false;
      }
    }
  } else if (typeof window.fbq === "function") {
    try {
      window.fbq("consent", "grant");
    } catch {
      return false;
    }
  }

  return pixelInitialized;
}

/**
 * Dispara PageView uma única vez por visualização de rota após consentimento de publicidade válido.
 */
export function trackMetaPageView(pageKey?: string): boolean {
  if (!canDispatchEvent()) return false;

  const resolvedKey = pageKey ?? window.location.pathname;
  if (lastTrackedPageViewKey === resolvedKey) {
    return false;
  }

  lastTrackedPageViewKey = resolvedKey;
  try {
    window.fbq!("track", "PageView");
    return true;
  } catch {
    return false;
  }
}

/**
 * Dispara evento Lead exclusivamente com parâmetros genéricos (sem nenhum dado pessoal),
 * devendo ser chamado somente após resposta HTTP 201 de sucesso dos formulários.
 */
export function trackMetaLead(formType: MetaLeadFormType): boolean {
  if (!canDispatchEvent()) return false;

  const params = LEAD_EVENT_PARAMS[formType];
  if (!params) return false;

  try {
    window.fbq!("track", "Lead", {
      content_name: params.content_name,
      content_category: params.content_category,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Mensura cliques nos links de WhatsApp com evento customizado WhatsAppClick,
 * sem transmitir dados pessoais e sem interferir na navegação/abertura do aplicativo.
 */
export function trackWhatsAppClick(placement: WhatsAppClickPlacement): boolean {
  try {
    if (!canDispatchEvent()) return false;
    window.fbq!("trackCustom", "WhatsAppClick", {
      content_category: "whatsapp",
      placement,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Utilitário exclusivo para isolamento de estado entre testes automatizados.
 */
export function resetMetaPixelStateForTests(): void {
  pixelInitialized = false;
  advertisingConsentActive = false;
  lastTrackedPageViewKey = null;
}
