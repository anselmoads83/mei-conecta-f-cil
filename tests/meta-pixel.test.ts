import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CONSENT_CHANGED_EVENT,
  CONSENT_REVOKED_COOKIE_NAME,
  CONSENT_REVOKED_STORAGE_KEY,
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  getCookieConsent,
  hasAdvertisingConsent,
  hasAnalyticsConsent,
  resetCookieConsentStateForTests,
  resolveConsentSaveOutcome,
  setCookieConsent,
} from "../src/lib/cookie-consent.ts";
import {
  META_PIXEL_ID,
  META_PIXEL_SCRIPT_ID,
  META_PIXEL_SCRIPT_SRC,
  resetMetaPixelStateForTests,
  syncMetaPixelConsent,
  trackMetaLead,
  trackMetaPageView,
  trackWhatsAppClick,
} from "../src/lib/meta-pixel.ts";

interface MockScriptElement {
  id: string;
  async: boolean;
  src: string;
  parentNode: MockParentNode | null;
}

interface MockParentNode {
  children: MockScriptElement[];
  insertBefore: (el: MockScriptElement) => void;
  appendChild: (el: MockScriptElement) => void;
}

interface MockBrowserControls {
  failLocalStorageSetItem: boolean;
  failLocalStorageRemoveItem: boolean;
  failSessionStorage: boolean;
  failCookies: boolean;
}

function setupMockBrowser() {
  const storage = new Map<string, string>();
  const sessionMap = new Map<string, string>();
  const cookieJar = new Map<string, string>();
  const dispatchedEvents: Array<{ type: string; detail: unknown }> = [];
  const scripts: MockScriptElement[] = [];

  const controls: MockBrowserControls = {
    failLocalStorageSetItem: false,
    failLocalStorageRemoveItem: false,
    failSessionStorage: false,
    failCookies: false,
  };

  const head: MockParentNode = {
    children: scripts,
    insertBefore(el: MockScriptElement) {
      el.parentNode = head;
      scripts.push(el);
    },
    appendChild(el: MockScriptElement) {
      el.parentNode = head;
      scripts.push(el);
    },
  };

  const mockWindow = {
    location: { pathname: "/", search: "", protocol: "https:" },
    localStorage: {
      getItem(key: string) {
        return storage.has(key) ? storage.get(key)! : null;
      },
      setItem(key: string, value: string) {
        if (controls.failLocalStorageSetItem) {
          throw new Error("QuotaExceededError: localStorage.setItem failed");
        }
        storage.set(key, value);
      },
      removeItem(key: string) {
        if (controls.failLocalStorageRemoveItem) {
          throw new Error("SecurityError: localStorage.removeItem failed");
        }
        storage.delete(key);
      },
      clear() {
        storage.clear();
      },
    },
    sessionStorage: {
      getItem(key: string) {
        if (controls.failSessionStorage) {
          throw new Error("SecurityError: sessionStorage unavailable");
        }
        return sessionMap.has(key) ? sessionMap.get(key)! : null;
      },
      setItem(key: string, value: string) {
        if (controls.failSessionStorage) {
          throw new Error("SecurityError: sessionStorage unavailable");
        }
        sessionMap.set(key, value);
      },
      removeItem(key: string) {
        if (controls.failSessionStorage) {
          throw new Error("SecurityError: sessionStorage unavailable");
        }
        sessionMap.delete(key);
      },
    },
    dispatchEvent(event: { type: string; detail?: unknown }) {
      dispatchedEvents.push({ type: event.type, detail: event.detail });
      return true;
    },
  } as unknown as Window & typeof globalThis;

  const mockDocument = {
    head,
    get cookie() {
      if (controls.failCookies) return "";
      return Array.from(cookieJar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    },
    set cookie(raw: string) {
      if (controls.failCookies) return;
      const parts = raw.split(";").map((p) => p.trim());
      const [nameVal, ...attrs] = parts;
      const eqIdx = nameVal.indexOf("=");
      if (eqIdx === -1) return;
      const name = nameVal.slice(0, eqIdx).trim();
      const val = nameVal.slice(eqIdx + 1).trim();
      const isExpired = attrs.some((a) => a.toLowerCase() === "max-age=0");
      if (isExpired) {
        cookieJar.delete(name);
      } else {
        cookieJar.set(name, val);
      }
    },
    getElementById(id: string) {
      return scripts.find((s) => s.id === id) ?? null;
    },
    getElementsByTagName(tag: string) {
      return tag === "script" ? scripts : [];
    },
    createElement(tag: string) {
      assert.equal(tag, "script");
      return { id: "", async: false, src: "", parentNode: null } satisfies MockScriptElement;
    },
  } as unknown as Document;

  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const originalCustomEvent = globalThis.CustomEvent;

  Object.defineProperty(globalThis, "window", {
    value: mockWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "document", {
    value: mockDocument,
    configurable: true,
    writable: true,
  });
  if (typeof globalThis.CustomEvent === "undefined") {
    Object.defineProperty(globalThis, "CustomEvent", {
      value: class MockCustomEvent {
        type: string;
        detail: unknown;
        constructor(type: string, init?: { detail?: unknown }) {
          this.type = type;
          this.detail = init?.detail;
        }
      },
      configurable: true,
      writable: true,
    });
  }

  resetCookieConsentStateForTests();
  resetMetaPixelStateForTests();

  return {
    storage,
    sessionMap,
    cookieJar,
    scripts,
    dispatchedEvents,
    mockWindow,
    controls,
    /**
     * Simula um recarregamento completo da página: zera memória JS, DOM e window.fbq,
     * preservando apenas o estado de armazenamento do navegador (localStorage/cookies/sessionStorage).
     */
    simulateReload() {
      resetCookieConsentStateForTests();
      resetMetaPixelStateForTests();
      scripts.length = 0;
      dispatchedEvents.length = 0;
      delete mockWindow.fbq;
      delete mockWindow._fbq;
    },
    cleanup() {
      resetCookieConsentStateForTests();
      resetMetaPixelStateForTests();
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, "document", {
        value: originalDocument,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, "CustomEvent", {
        value: originalCustomEvent,
        configurable: true,
        writable: true,
      });
    },
  };
}

test("[ssr] consentimento e Meta Pixel operam com segurança sem window/document", () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  Object.defineProperty(globalThis, "window", {
    value: undefined,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "document", {
    value: undefined,
    configurable: true,
    writable: true,
  });

  try {
    resetCookieConsentStateForTests();
    resetMetaPixelStateForTests();
    assert.equal(getCookieConsent(), null);
    assert.equal(setCookieConsent("accepted"), null);
    assert.equal(hasAdvertisingConsent(), false);
    assert.equal(hasAnalyticsConsent(), false);
    assert.equal(syncMetaPixelConsent(null), false);
    assert.equal(trackMetaPageView("/"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackWhatsAppClick("floating_button"), false);
  } finally {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "document", {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
  }
});

test("[consentimento] versões anteriores (1.0.0 e 2.0.0) são invalidadas para exigir renovação", () => {
  const env = setupMockBrowser();
  try {
    assert.equal(CONSENT_VERSION, "2.1.0");

    // Versão 1.0.0 legada
    env.storage.set(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        status: "accepted",
        version: "1.0.0",
        updatedAt: "2026-11-01T12:00:00.000Z",
      })
    );
    assert.equal(getCookieConsent(), null);
    assert.equal(hasAdvertisingConsent(), false);

    // Versão 2.0.0 anterior
    env.storage.set(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        status: "accepted",
        preferences: { necessary: true, analytics: true, advertising: true },
        version: "2.0.0",
        updatedAt: "2026-12-03T12:00:00.000Z",
      })
    );
    assert.equal(getCookieConsent(), null);
    assert.equal(hasAdvertisingConsent(), false);
    assert.equal(syncMetaPixelConsent(getCookieConsent()), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);
  } finally {
    env.cleanup();
  }
});

test("[pixel] nenhum script ou evento é disparado antes do consentimento ou após recusa", () => {
  const env = setupMockBrowser();
  try {
    assert.equal(syncMetaPixelConsent(getCookieConsent()), false);
    assert.equal(trackMetaPageView("/"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackMetaLead("fale_conosco"), false);
    assert.equal(trackWhatsAppClick("floating_button"), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);

    const rejected = setCookieConsent("rejected");
    assert.ok(rejected);
    assert.equal(rejected.persisted, true);
    assert.equal(rejected.record.status, "rejected");
    assert.equal(rejected.record.preferences.analytics, false);
    assert.equal(rejected.record.preferences.advertising, false);
    assert.equal(syncMetaPixelConsent(rejected.record), false);
    assert.equal(trackMetaPageView("/"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackWhatsAppClick("header_desktop"), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);
  } finally {
    env.cleanup();
  }
});

test("[consentimento] escolha granular mantém publicidade independente de análise", () => {
  const env = setupMockBrowser();
  try {
    const analyticsOnly = setCookieConsent({ analytics: true, advertising: false });
    assert.ok(analyticsOnly);
    assert.equal(analyticsOnly.persisted, true);
    assert.equal(analyticsOnly.record.status, "custom");
    assert.equal(hasAnalyticsConsent(analyticsOnly.record), true);
    assert.equal(hasAdvertisingConsent(analyticsOnly.record), false);
    assert.equal(syncMetaPixelConsent(analyticsOnly.record), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);

    const adsOnly = setCookieConsent({ analytics: false, advertising: true });
    assert.ok(adsOnly);
    assert.equal(adsOnly.persisted, true);
    assert.equal(adsOnly.record.status, "custom");
    assert.equal(hasAnalyticsConsent(adsOnly.record), false);
    assert.equal(hasAdvertisingConsent(adsOnly.record), true);
    assert.equal(syncMetaPixelConsent(adsOnly.record), true);
    assert.equal(env.scripts.length, 1);
    assert.equal(env.scripts[0].id, META_PIXEL_SCRIPT_ID);
    assert.equal(env.scripts[0].src, META_PIXEL_SCRIPT_SRC);
    assert.equal(env.scripts[0].async, true);
    assert.equal(
      env.dispatchedEvents.some((ev) => ev.type === CONSENT_CHANGED_EVENT),
      true
    );
  } finally {
    env.cleanup();
  }
});

test("[pixel] aceite inicializa sem correspondência avançada e evita PageView duplicado", () => {
  const env = setupMockBrowser();
  try {
    const accepted = setCookieConsent("accepted");
    assert.ok(accepted);
    assert.equal(accepted.persisted, true);
    assert.equal(syncMetaPixelConsent(accepted.record), true);

    assert.equal(env.scripts.length, 1);
    const queue = env.mockWindow.fbq?.queue ?? [];

    assert.deepEqual(queue[0], ["set", "autoConfig", false, META_PIXEL_ID]);
    assert.deepEqual(queue[1], ["consent", "grant"]);
    assert.deepEqual(queue[2], ["init", META_PIXEL_ID]);
    assert.equal(queue[2].length, 2);

    assert.equal(trackMetaPageView("/"), true);
    assert.equal(trackMetaPageView("/"), false);

    assert.equal(trackMetaPageView("/politica-de-privacidade"), true);
    assert.equal(trackMetaPageView("/politica-de-privacidade"), false);

    const pageViewCalls = queue.filter((args) => args[0] === "track" && args[1] === "PageView");
    assert.equal(pageViewCalls.length, 2);
  } finally {
    env.cleanup();
  }
});

test("[pixel] revogação interrompe imediatamente eventos futuros", () => {
  const env = setupMockBrowser();
  try {
    const accepted = setCookieConsent("accepted");
    assert.ok(accepted);
    assert.equal(syncMetaPixelConsent(accepted.record), true);
    assert.equal(trackMetaPageView("/"), true);

    const revoked = setCookieConsent({ analytics: true, advertising: false });
    assert.ok(revoked);
    assert.equal(syncMetaPixelConsent(revoked.record), false);

    const queue = env.mockWindow.fbq?.queue ?? [];
    assert.deepEqual(queue[queue.length - 1], ["consent", "revoke"]);

    const countBefore = queue.length;
    assert.equal(trackMetaPageView("/politica-de-privacidade"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackMetaLead("fale_conosco"), false);
    assert.equal(trackWhatsAppClick("floating_button"), false);
    assert.equal(queue.length, countBefore);
  } finally {
    env.cleanup();
  }
});

test("[revogação fail-closed] revogação com localStorage.setItem lançando exceção bloqueia imediatamente PageView, Lead e WhatsAppClick", () => {
  const env = setupMockBrowser();
  try {
    // 1. Aceite prévio válido e Pixel inicializado
    const accepted = setCookieConsent("accepted");
    assert.ok(accepted && accepted.persisted);
    assert.equal(syncMetaPixelConsent(accepted.record), true);
    assert.equal(trackMetaPageView("/"), true);

    const eventsCountBefore = env.dispatchedEvents.length;

    // 2. localStorage.setItem passa a lançar exceção (e mesmo com removeItem falhando, aceite antigo continua legível!)
    env.controls.failLocalStorageSetItem = true;
    env.controls.failLocalStorageRemoveItem = true;

    const revoked = setCookieConsent("rejected");
    assert.ok(revoked);
    assert.equal(revoked.persisted, false);
    assert.equal(revoked.record.preferences.advertising, false);

    // 3. CONSENT_CHANGED_EVENT foi emitido obrigatoriamente com estado fail-closed
    assert.equal(env.dispatchedEvents.length, eventsCountBefore + 1);
    const lastEvent = env.dispatchedEvents[env.dispatchedEvents.length - 1];
    assert.equal(lastEvent.type, CONSENT_CHANGED_EVENT);
    assert.equal(hasAdvertisingConsent(lastEvent.detail as never), false);

    // 4. Sincronização revoga no Pixel e bloqueia imediatamente PageView, Lead e WhatsAppClick
    assert.equal(syncMetaPixelConsent(revoked.record), false);
    const queue = env.mockWindow.fbq?.queue ?? [];
    assert.deepEqual(queue[queue.length - 1], ["consent", "revoke"]);

    const queueCountAfterRevoke = queue.length;
    assert.equal(trackMetaPageView("/politica-de-privacidade"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackMetaLead("fale_conosco"), false);
    assert.equal(trackWhatsAppClick("floating_button"), false);
    assert.equal(queue.length, queueCountAfterRevoke);
  } finally {
    env.cleanup();
  }
});

test("[revogação fail-closed] recusa inicial com falha de persistência emite evento e impede carregamento do Pixel", () => {
  const env = setupMockBrowser();
  try {
    env.controls.failLocalStorageSetItem = true;

    const rejected = setCookieConsent("rejected");
    assert.ok(rejected);
    assert.equal(rejected.persisted, false);
    assert.equal(rejected.record.preferences.advertising, false);
    assert.equal(
      env.dispatchedEvents.some((ev) => ev.type === CONSENT_CHANGED_EVENT),
      true
    );

    assert.equal(syncMetaPixelConsent(rejected.record), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);
    assert.equal(trackMetaPageView("/"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackWhatsAppClick("header_desktop"), false);
  } finally {
    env.cleanup();
  }
});

test("[revogação fail-closed] consentimento antigo ainda legível não autoriza Pixel após recarregamento (via remoção, cookie/session ou storage somente leitura)", () => {
  const env = setupMockBrowser();
  try {
    // Cenário A: setItem falha, removeItem consegue apagar o aceite antigo
    const acceptedA = setCookieConsent("accepted");
    assert.ok(acceptedA && acceptedA.persisted);
    env.controls.failLocalStorageSetItem = true;
    const revokedA = setCookieConsent("rejected");
    assert.ok(revokedA && !revokedA.persisted);
    assert.equal(env.storage.has(CONSENT_STORAGE_KEY), false);

    env.controls.failLocalStorageSetItem = false;
    env.simulateReload();
    assert.equal(getCookieConsent(), null);
    assert.equal(syncMetaPixelConsent(getCookieConsent()), false);
    assert.equal(env.scripts.length, 0);

    // Cenário B: setItem e removeItem falham (aceite antigo permanece legível!), mas cookie/sessionStorage grava marcador de revogação
    const acceptedB = setCookieConsent("accepted");
    assert.ok(acceptedB && acceptedB.persisted);
    env.controls.failLocalStorageSetItem = true;
    env.controls.failLocalStorageRemoveItem = true;
    const revokedB = setCookieConsent("rejected");
    assert.ok(revokedB && !revokedB.persisted && revokedB.revocationPersisted);
    assert.equal(env.storage.has(CONSENT_STORAGE_KEY), true); // aceite antigo ainda está no localStorage!
    assert.equal(env.cookieJar.get(CONSENT_REVOKED_COOKIE_NAME), "1");
    assert.equal(env.sessionMap.get(CONSENT_REVOKED_STORAGE_KEY), "1");

    // Mesmo se o localStorage voltar a ficar gravável no recarregamento, o marcador de revogação impede reaproveitar o aceite antigo
    env.controls.failLocalStorageSetItem = false;
    env.controls.failLocalStorageRemoveItem = false;
    env.simulateReload();
    assert.equal(getCookieConsent(), null);
    assert.equal(hasAdvertisingConsent(), false);
    assert.equal(syncMetaPixelConsent(getCookieConsent()), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);

    // Cenário C (pior caso extremo): TUDO falha na escrita (localStorage.setItem, removeItem, cookie e sessionStorage),
    // enquanto localStorage.getItem continua retornando o aceite antigo após recarregamento!
    const acceptedC = setCookieConsent("accepted");
    assert.ok(acceptedC && acceptedC.persisted);
    env.controls.failLocalStorageSetItem = true;
    env.controls.failLocalStorageRemoveItem = true;
    env.controls.failCookies = true;
    env.controls.failSessionStorage = true;

    const revokedC = setCookieConsent("rejected");
    assert.ok(revokedC && !revokedC.persisted && !revokedC.revocationPersisted);
    assert.equal(env.storage.has(CONSENT_STORAGE_KEY), true); // aceite antigo ainda legível

    // Recarregamento completo (estado em memória zerado!)
    env.simulateReload();
    // Como a persistência de revogação não pode ser garantida, o aceite antigo é tratado como não confiável (null)
    assert.equal(getCookieConsent(), null);
    assert.equal(hasAdvertisingConsent(), false);
    assert.equal(syncMetaPixelConsent(getCookieConsent()), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);
    assert.equal(trackMetaPageView("/"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackWhatsAppClick("floating_button"), false);
  } finally {
    env.cleanup();
  }
});

test("[revogação definitiva 07.2.3] falha total de persistência + recarregamento com escrita restaurada e aceite antigo legível mantém Pixel bloqueado até novo aceite explícito", () => {
  const env = setupMockBrowser();
  try {
    // 1. Registrar consentimento publicitário válido
    const initialAccept = setCookieConsent("accepted");
    assert.ok(initialAccept && initialAccept.persisted);
    assert.equal(initialAccept.record.preferences.advertising, true);
    assert.equal(syncMetaPixelConsent(initialAccept.record), true);
    assert.equal(trackMetaPageView("/"), true);

    // 2. Simular falha de escrita e remoção no localStorage, falha em sessionStorage e impossibilidade de gravar cookies
    env.controls.failLocalStorageSetItem = true;
    env.controls.failLocalStorageRemoveItem = true;
    env.controls.failSessionStorage = true;
    env.controls.failCookies = true;

    // 3. Solicitar revogação
    const revoked = setCookieConsent("rejected");
    assert.ok(revoked);
    assert.equal(revoked.persisted, false);
    assert.equal(revoked.revocationPersisted, false);
    assert.equal(revoked.record.preferences.advertising, false);

    // 4. Confirmar bloqueio imediato do Pixel
    assert.equal(syncMetaPixelConsent(revoked.record), false);
    const queueBeforeReload = env.mockWindow.fbq?.queue ?? [];
    assert.deepEqual(queueBeforeReload[queueBeforeReload.length - 1], ["consent", "revoke"]);
    const countAfterRevoke = queueBeforeReload.length;
    assert.equal(trackMetaPageView("/politica-de-privacidade"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackMetaLead("fale_conosco"), false);
    assert.equal(trackWhatsAppClick("floating_button"), false);
    assert.equal(queueBeforeReload.length, countAfterRevoke);

    // 5. Simular recarregamento, eliminando exclusivamente o estado em memória
    env.simulateReload();

    // 6. Restaurar a capacidade de escrita antes da primeira leitura do consentimento
    env.controls.failLocalStorageSetItem = false;
    env.controls.failLocalStorageRemoveItem = false;
    env.controls.failSessionStorage = false;
    env.controls.failCookies = false;

    // 7. Manter e confirmar que o aceite antigo segue legível no armazenamento
    const rawStored = env.storage.get(CONSENT_STORAGE_KEY);
    assert.ok(rawStored);
    assert.equal(JSON.parse(rawStored).preferences.advertising, true);

    // 8. Confirmar que PageView, Lead e WhatsAppClick continuam bloqueados (sem reativação automática)
    assert.equal(getCookieConsent(), null);
    assert.equal(hasAdvertisingConsent(), false);
    assert.equal(syncMetaPixelConsent(getCookieConsent()), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);
    assert.equal(trackMetaPageView("/"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackMetaLead("fale_conosco"), false);
    assert.equal(trackWhatsAppClick("floating_button"), false);

    // 9. Confirmar que somente um novo aceite explícito autoriza a publicidade
    const freshAccept = setCookieConsent({ analytics: false, advertising: true });
    assert.ok(freshAccept && freshAccept.persisted);
    assert.equal(freshAccept.record.preferences.advertising, true);
    assert.equal(syncMetaPixelConsent(freshAccept.record), true);
    assert.equal(env.scripts.length, 1);
    assert.equal(trackMetaPageView("/"), true);
    assert.equal(trackMetaLead("mei_360"), true);
    assert.equal(trackWhatsAppClick("floating_button"), true);
  } finally {
    env.cleanup();
  }
});

test("[revogação fail-closed] recusa válida persiste entre recarregamentos e renovação explícita reativa na sessão ativa", () => {
  const env = setupMockBrowser();
  try {
    // Recusa explícita com storage saudável persiste após recarregamento (sem reabrir banner e sem carregar Pixel)
    const rejected = setCookieConsent("rejected");
    assert.ok(rejected && rejected.persisted);
    env.simulateReload();
    const reloadedReject = getCookieConsent();
    assert.ok(reloadedReject);
    assert.equal(reloadedReject.status, "rejected");
    assert.equal(reloadedReject.preferences.advertising, false);
    assert.equal(syncMetaPixelConsent(reloadedReject), false);
    assert.equal(env.scripts.length, 0);

    // Renovação explícita limpa marcadores e autoriza publicidade na sessão ativa
    const renewed = setCookieConsent({ analytics: false, advertising: true });
    assert.ok(renewed && renewed.persisted);
    assert.equal(renewed.record.preferences.advertising, true);
    assert.equal(env.cookieJar.has(CONSENT_REVOKED_COOKIE_NAME), false);
    assert.equal(env.sessionMap.has(CONSENT_REVOKED_STORAGE_KEY), false);
    assert.equal(syncMetaPixelConsent(renewed.record), true);
    assert.equal(trackMetaPageView("/"), true);

    // Novo recarregamento não confia automaticamente no aceite antigo em localStorage (modelo conservador)
    env.simulateReload();
    assert.equal(getCookieConsent(), null);
    assert.equal(hasAdvertisingConsent(), false);
    assert.equal(syncMetaPixelConsent(getCookieConsent()), false);
    assert.equal(env.scripts.length, 0);
  } finally {
    env.cleanup();
  }
});

test("[ui] falha de armazenamento não exibe confirmação falsa e mantém banner com aviso claro", () => {
  const env = setupMockBrowser();
  try {
    env.controls.failLocalStorageSetItem = true;

    // Tentativa de revogação/recusa com falha de armazenamento
    const failedReject = setCookieConsent("rejected");
    const rejectOutcome = resolveConsentSaveOutcome(failedReject, false);
    assert.equal(rejectOutcome.shouldCloseBanner, false);
    assert.equal(rejectOutcome.displayedStatus, null);
    assert.equal(rejectOutcome.advertisingEnabled, false);
    assert.ok(rejectOutcome.storageErrorMessage);
    assert.match(rejectOutcome.storageErrorMessage!, /Não foi possível salvar/i);

    // Tentativa de aceite com falha de armazenamento (fail-closed, sem falso "Opcionais Ativos")
    const failedAccept = setCookieConsent("accepted");
    assert.ok(failedAccept);
    assert.equal(failedAccept.persisted, false);
    assert.equal(failedAccept.record.preferences.advertising, false);
    const acceptOutcome = resolveConsentSaveOutcome(failedAccept, true);
    assert.equal(acceptOutcome.shouldCloseBanner, false);
    assert.equal(acceptOutcome.displayedStatus, null);
    assert.equal(acceptOutcome.advertisingEnabled, false);
    assert.ok(acceptOutcome.storageErrorMessage);
    assert.match(acceptOutcome.storageErrorMessage!, /permanece desativado/i);

    // Quando o armazenamento funciona, o banner fecha normalmente sem erro
    env.controls.failLocalStorageSetItem = false;
    const validAccept = setCookieConsent("accepted");
    const okOutcome = resolveConsentSaveOutcome(validAccept, true);
    assert.equal(okOutcome.shouldCloseBanner, true);
    assert.equal(okOutcome.displayedStatus, "accepted");
    assert.equal(okOutcome.advertisingEnabled, true);
    assert.equal(okOutcome.storageErrorMessage, null);

    // Verificação estática do componente CookieConsentBanner.tsx
    const bannerSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/CookieConsentBanner.tsx"),
      "utf8"
    );
    assert.equal(bannerSource.includes("resolveConsentSaveOutcome"), true);
    assert.equal(bannerSource.includes('role="alert"'), true);
    assert.equal(bannerSource.includes("Fechar aviso e continuar navegando"), true);
  } finally {
    env.cleanup();
  }
});

test("[pixel] eventos Lead e WhatsAppClick distinguem origens sem transmitir dados pessoais", () => {
  const env = setupMockBrowser();
  try {
    const accepted = setCookieConsent("accepted");
    assert.ok(accepted);
    assert.equal(syncMetaPixelConsent(accepted.record), true);

    const simulatedResponses: Array<{ ok: boolean; status: number; form: "mei_360" | "fale_conosco" }> = [
      { ok: false, status: 400, form: "mei_360" },
      { ok: false, status: 502, form: "fale_conosco" },
      { ok: true, status: 200, form: "mei_360" },
      { ok: true, status: 201, form: "mei_360" },
      { ok: true, status: 201, form: "fale_conosco" },
    ];

    for (const res of simulatedResponses) {
      if (res.ok && res.status === 201) {
        assert.equal(trackMetaLead(res.form), true);
      }
    }

    assert.equal(trackWhatsAppClick("floating_button"), true);
    assert.equal(trackWhatsAppClick("plans_card"), true);

    const queue = env.mockWindow.fbq?.queue ?? [];
    const leadCalls = queue.filter((args) => args[0] === "track" && args[1] === "Lead");
    assert.equal(leadCalls.length, 2);
    assert.deepEqual(leadCalls[0][2], {
      content_name: "MEI 360",
      content_category: "mei_360",
    });
    assert.deepEqual(leadCalls[1][2], {
      content_name: "Fale Conosco",
      content_category: "fale_conosco",
    });

    const waCalls = queue.filter(
      (args) => args[0] === "trackCustom" && args[1] === "WhatsAppClick"
    );
    assert.equal(waCalls.length, 2);
    assert.deepEqual(waCalls[0][2], {
      content_category: "whatsapp",
      placement: "floating_button",
    });
    assert.deepEqual(waCalls[1][2], {
      content_category: "whatsapp",
      placement: "plans_card",
    });

    const serialized = JSON.stringify(queue).toLowerCase();
    for (const forbidden of ["email", "phone", "whatsapp_number", "cnpj", "cpf", "mensagem", "nome"]) {
      assert.equal(serialized.includes(forbidden), false);
    }
  } finally {
    env.cleanup();
  }
});

test("[pixel] WhatsAppClick nunca lança exceção mesmo se fbq falhar", () => {
  const env = setupMockBrowser();
  try {
    const accepted = setCookieConsent("accepted");
    assert.ok(accepted);
    assert.equal(syncMetaPixelConsent(accepted.record), true);

    env.mockWindow.fbq = () => {
      throw new Error("Simulated external script failure");
    };

    assert.doesNotThrow(() => {
      const result = trackWhatsAppClick("floating_button");
      assert.equal(result, false);
    });
  } finally {
    env.cleanup();
  }
});

test("[estático] ausência de noscript de bypass e disparo de Lead condicionado exclusivamente a 201", () => {
  const rootDir = process.cwd();
  const rootFile = fs.readFileSync(path.join(rootDir, "src/routes/__root.tsx"), "utf8");
  const mei360File = fs.readFileSync(path.join(rootDir, "src/components/Mei360Modal.tsx"), "utf8");
  const contactFile = fs.readFileSync(
    path.join(rootDir, "src/components/FloatingContactForm.tsx"),
    "utf8"
  );
  const policyFile = fs.readFileSync(
    path.join(rootDir, "src/routes/politica-de-privacidade.tsx"),
    "utf8"
  );

  assert.equal(rootFile.toLowerCase().includes("<noscript"), false);
  assert.equal(rootFile.includes("facebook.com/tr"), false);

  assert.match(
    mei360File,
    /if \(result && result\.ok === true && result\.status === 201\) \{\s*trackMetaLead\("mei_360"\);/
  );
  assert.match(
    contactFile,
    /if \(result && result\.ok === true && result\.gravado === true && result\.status === 201\) \{\s*trackMetaLead\("fale_conosco"\);/
  );

  assert.equal(policyFile.includes("Meta Pixel"), true);
});
