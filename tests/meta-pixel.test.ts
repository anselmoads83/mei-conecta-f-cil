import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CONSENT_CHANGED_EVENT,
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  getCookieConsent,
  hasAdvertisingConsent,
  hasAnalyticsConsent,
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

function setupMockBrowser() {
  const storage = new Map<string, string>();
  const dispatchedEvents: Array<{ type: string; detail: unknown }> = [];
  const scripts: MockScriptElement[] = [];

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
    location: { pathname: "/", search: "" },
    localStorage: {
      getItem(key: string) {
        return storage.has(key) ? storage.get(key)! : null;
      },
      setItem(key: string, value: string) {
        storage.set(key, value);
      },
      removeItem(key: string) {
        storage.delete(key);
      },
      clear() {
        storage.clear();
      },
    },
    dispatchEvent(event: { type: string; detail?: unknown }) {
      dispatchedEvents.push({ type: event.type, detail: event.detail });
      return true;
    },
  } as unknown as Window & typeof globalThis;

  const mockDocument = {
    head,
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

  resetMetaPixelStateForTests();

  return {
    storage,
    scripts,
    dispatchedEvents,
    mockWindow,
    cleanup() {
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

test("[consentimento] versão anterior (1.0.0) é invalidada para exigir renovação", () => {
  const env = setupMockBrowser();
  try {
    env.storage.set(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        status: "accepted",
        version: "1.0.0",
        updatedAt: "2026-11-01T12:00:00.000Z",
      })
    );

    assert.equal(CONSENT_VERSION, "2.0.0");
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
    // Antes do consentimento
    assert.equal(syncMetaPixelConsent(getCookieConsent()), false);
    assert.equal(trackMetaPageView("/"), false);
    assert.equal(trackMetaLead("mei_360"), false);
    assert.equal(trackMetaLead("fale_conosco"), false);
    assert.equal(trackWhatsAppClick("floating_button"), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);

    // Após recusa explícita
    const rejected = setCookieConsent("rejected");
    assert.ok(rejected);
    assert.equal(rejected.status, "rejected");
    assert.equal(rejected.preferences.analytics, false);
    assert.equal(rejected.preferences.advertising, false);
    assert.equal(syncMetaPixelConsent(rejected), false);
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
    // Somente análise aceita; publicidade recusada
    const analyticsOnly = setCookieConsent({ analytics: true, advertising: false });
    assert.ok(analyticsOnly);
    assert.equal(analyticsOnly.status, "custom");
    assert.equal(hasAnalyticsConsent(analyticsOnly), true);
    assert.equal(hasAdvertisingConsent(analyticsOnly), false);
    assert.equal(syncMetaPixelConsent(analyticsOnly), false);
    assert.equal(env.scripts.length, 0);
    assert.equal(env.mockWindow.fbq, undefined);

    // Somente publicidade aceita; análise recusada
    const adsOnly = setCookieConsent({ analytics: false, advertising: true });
    assert.ok(adsOnly);
    assert.equal(adsOnly.status, "custom");
    assert.equal(hasAnalyticsConsent(adsOnly), false);
    assert.equal(hasAdvertisingConsent(adsOnly), true);
    assert.equal(syncMetaPixelConsent(adsOnly), true);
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
    assert.equal(syncMetaPixelConsent(accepted), true);

    assert.equal(env.scripts.length, 1);
    const queue = env.mockWindow.fbq?.queue ?? [];

    // Verifica autoConfig desativado, consent grant e init sem dados pessoais
    assert.deepEqual(queue[0], ["set", "autoConfig", false, META_PIXEL_ID]);
    assert.deepEqual(queue[1], ["consent", "grant"]);
    assert.deepEqual(queue[2], ["init", META_PIXEL_ID]);
    assert.equal(queue[2].length, 2);

    // Primeiro PageView na home dispara
    assert.equal(trackMetaPageView("/"), true);
    // Segundo PageView na mesma visualização é deduplicado
    assert.equal(trackMetaPageView("/"), false);

    // Navegação para outra rota dispara uma única vez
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
    assert.equal(syncMetaPixelConsent(accepted), true);
    assert.equal(trackMetaPageView("/"), true);

    // Revogação do consentimento de publicidade
    const revoked = setCookieConsent({ analytics: true, advertising: false });
    assert.equal(syncMetaPixelConsent(revoked), false);

    const queue = env.mockWindow.fbq?.queue ?? [];
    const lastCallAfterRevoke = queue[queue.length - 1];
    assert.deepEqual(lastCallAfterRevoke, ["consent", "revoke"]);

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

test("[pixel] eventos Lead e WhatsAppClick distinguem origens sem transmitir dados pessoais", () => {
  const env = setupMockBrowser();
  try {
    const accepted = setCookieConsent("accepted");
    assert.equal(syncMetaPixelConsent(accepted), true);

    // Simulação do fluxo de formulário: somente 201 dispara Lead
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

    // Garante que nenhuma chave de dado pessoal exista em qualquer payload da fila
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
    assert.equal(syncMetaPixelConsent(accepted), true);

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

  // Nenhum <noscript> ou pixel hardcoded no HTML SSR
  assert.equal(rootFile.toLowerCase().includes("<noscript"), false);
  assert.equal(rootFile.includes("facebook.com/tr"), false);

  // Disparo de Lead condicionado a status === 201 nos dois formulários
  assert.match(
    mei360File,
    /if \(result && result\.ok === true && result\.status === 201\) \{\s*trackMetaLead\("mei_360"\);/
  );
  assert.match(
    contactFile,
    /if \(result && result\.ok === true && result\.gravado === true && result\.status === 201\) \{\s*trackMetaLead\("fale_conosco"\);/
  );

  // Política de Privacidade atualizada informando Meta Pixel
  assert.equal(policyFile.includes("Meta Pixel"), true);
});
