export function parseXml(source: string, type: DOMParserSupportedType = 'application/xml'): Document {
  const doc = new DOMParser().parseFromString(source, type);
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err && type !== 'text/html') {
    // Retry leniently as HTML — many real-world files are slightly broken XML.
    return new DOMParser().parseFromString(source, 'text/html');
  }
  return doc;
}

/** Elements by local name, ignoring namespaces/prefixes. */
export function byLocalName(root: Document | Element, name: string): Element[] {
  const all = root.getElementsByTagName('*');
  const out: Element[] = [];
  for (let i = 0; i < all.length; i++) if (all[i].localName.toLowerCase() === name) out.push(all[i]);
  return out;
}

export function childrenByLocalName(el: Element, name: string): Element[] {
  return Array.from(el.children).filter((c) => c.localName.toLowerCase() === name);
}

export function cleanText(s: string | null | undefined): string {
  return (s ?? '').replace(/[\s\u00A0]+/g, ' ').trim();
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
