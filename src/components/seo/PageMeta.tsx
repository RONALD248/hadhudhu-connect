import { useEffect } from "react";

const SITE_URL = "https://sacred-harmony-db.lovable.app";
const SITE_NAME = "Hadhudhu SDA Church";

interface PageMetaProps {
  title: string;
  description: string;
  path: string;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

const MANAGED = "data-page-meta";

function upsert(selector: string, create: () => HTMLElement, apply: (el: HTMLElement) => void) {
  let el = document.head.querySelector<HTMLElement>(selector);
  if (!el) {
    el = create();
    el.setAttribute(MANAGED, "true");
    document.head.appendChild(el);
  }
  apply(el);
}

function setMeta(attr: "name" | "property", key: string, content: string) {
  upsert(
    `meta[${attr}="${key}"]`,
    () => {
      const m = document.createElement("meta");
      m.setAttribute(attr, key);
      return m;
    },
    (el) => el.setAttribute("content", content),
  );
}

/**
 * Per-route head tags: title, description, canonical, og:*, twitter:* and JSON-LD.
 * Writes directly to document.head to keep the head in sync without extra providers.
 */
export function PageMeta({ title, description, path, jsonLd }: PageMetaProps) {
  const url = `${SITE_URL}${path}`;
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} — ${SITE_NAME}`;
  const schemaJson = jsonLd
    ? JSON.stringify(Array.isArray(jsonLd) ? jsonLd : [jsonLd])
    : null;

  useEffect(() => {
    document.title = fullTitle;

    setMeta("name", "description", description);
    setMeta("property", "og:title", fullTitle);
    setMeta("property", "og:description", description);
    setMeta("property", "og:url", url);
    setMeta("property", "og:type", "website");
    setMeta("name", "twitter:title", fullTitle);
    setMeta("name", "twitter:description", description);

    upsert(
      'link[rel="canonical"]',
      () => {
        const l = document.createElement("link");
        l.setAttribute("rel", "canonical");
        return l;
      },
      (el) => el.setAttribute("href", url),
    );

    // JSON-LD structured data (replaced on every route change)
    document
      .head.querySelectorAll(`script[type="application/ld+json"][${MANAGED}]`)
      .forEach((n) => n.remove());

    if (schemaJson) {
      const script = document.createElement("script");
      script.type = "application/ld+json";
      script.setAttribute(MANAGED, "true");
      script.textContent = schemaJson;
      document.head.appendChild(script);
    }
  }, [fullTitle, description, url, schemaJson]);

  return null;
}
