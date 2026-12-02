// Template fingerprints and lineages ("families").
// A family is watchers that share HTML/CSS DNA: single-linkage clustering on
// Jaccard >= 0.6 over class tokens + fonts, or SimHash Hamming distance <= 6.

import type { HTMLElement } from "node-html-parser";
import type { Doc } from "../lib/html.ts";

export interface Fingerprint {
  simhash: string; // 16 hex chars
  classes: string[];
  fonts: string[];
  colors: string[];
}

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const MASK64 = 0xffffffffffffffffn;

function fnv1a64(s: string): bigint {
  let h = FNV_OFFSET;
  for (let i = 0; i < s.length; i++) {
    h ^= BigInt(s.charCodeAt(i));
    h = (h * FNV_PRIME) & MASK64;
  }
  return h;
}

export function simhash(features: Map<string, number>): string {
  const v = new Array<number>(64).fill(0);
  for (const [f, w] of features) {
    const h = fnv1a64(f);
    for (let i = 0; i < 64; i++) v[i] += (h >> BigInt(i)) & 1n ? w : -w;
  }
  let out = 0n;
  for (let i = 0; i < 64; i++) if (v[i] > 0) out |= 1n << BigInt(i);
  return out.toString(16).padStart(16, "0");
}

export function hamming(a: string, b: string): number {
  let x = BigInt("0x" + a) ^ BigInt("0x" + b);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

export function jaccard(a: string[], b: string[]): number {
  if (!a.length && !b.length) return 0;
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

function walk(el: HTMLElement, path: string[], out: Map<string, number>) {
  for (const child of el.childNodes) {
    const c = child as HTMLElement;
    if (!c.tagName) continue;
    const tag = c.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "svg") continue;
    const next = [...path, tag].slice(-4); // shingles of the last 4 ancestors
    const key = next.join(">");
    out.set(key, (out.get(key) ?? 0) + 1);
    walk(c, next, out);
  }
}

function cssText(doc: Doc): string {
  const parts = doc.querySelectorAll("style").map((s) => s.text);
  for (const el of doc.querySelectorAll("[style]")) parts.push(el.getAttribute("style") ?? "");
  return parts.join("\n");
}

function topN(counts: Map<string, number>, n: number): string[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([k]) => k);
}

/** Build a fingerprint from a (rendered) DOM, merged with what the browser computed when available. */
export function fingerprint(doc: Doc, computed?: { fonts: string[]; colors: string[] }): Fingerprint {
  const paths = new Map<string, number>();
  const body = doc.querySelector("body") ?? doc;
  walk(body, [], paths);

  const classes = new Set<string>();
  for (const el of doc.querySelectorAll("[class]")) {
    for (const c of (el.getAttribute("class") ?? "").split(/\s+/)) {
      // Drop hashed CSS-module / Tailwind-JIT noise.
      if (c && c.length < 40 && !/^(css|sc|jsx|svelte|astro)-[a-z0-9]{4,}$/i.test(c) && !/\d{3,}/.test(c)) classes.add(c);
    }
  }

  const css = cssText(doc);
  const fonts = new Map<string, number>();
  for (const m of css.matchAll(/font-family\s*:\s*([^;}{]+)/gi)) {
    const first = m[1].split(",")[0].replace(/["']/g, "").trim().toLowerCase();
    if (first && !first.startsWith("var(")) fonts.set(first, (fonts.get(first) ?? 0) + 1);
  }
  for (const l of doc.querySelectorAll("link[href*='fonts.googleapis.com']")) {
    for (const m of (l.getAttribute("href") ?? "").matchAll(/family=([^:&]+)/g)) {
      const f = decodeURIComponent(m[1]).replace(/\+/g, " ").toLowerCase();
      fonts.set(f, (fonts.get(f) ?? 0) + 5);
    }
  }
  for (const f of computed?.fonts ?? []) fonts.set(f, (fonts.get(f) ?? 0) + 10);

  const colors = new Map<string, number>();
  for (const m of css.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi)) {
    const c = m[0].toLowerCase();
    colors.set(c, (colors.get(c) ?? 0) + 1);
  }
  for (const c of computed?.colors ?? []) colors.set(c, (colors.get(c) ?? 0) + 10);

  return {
    simhash: simhash(paths),
    classes: [...classes].sort().slice(0, 400),
    fonts: topN(fonts, 6),
    colors: topN(colors, 8),
  };
}

export function similar(a: Fingerprint, b: Fingerprint): boolean {
  const j = jaccard([...a.classes, ...a.fonts.map((f) => "font:" + f)], [...b.classes, ...b.fonts.map((f) => "font:" + f)]);
  return j >= 0.6 || hamming(a.simhash, b.simhash) <= 6;
}

export interface FamilyInput {
  id: string;
  name: string;
  fingerprint: Fingerprint | null;
  /** Domain registration (or repo creation) date; the earliest member founds the family. */
  created_at: string | null;
}

export interface Family {
  name: string;
  founder_id: string;
  member_ids: string[];
}

export type FamilyRole = "solo" | "founder" | "copy";

/** Single-linkage clustering. Families have 2+ members; everyone else is solo. */
export function clusterFamilies(inputs: FamilyInput[]): { families: Family[]; role: Record<string, FamilyRole>; family_of: Record<string, string> } {
  const items = inputs.filter((i) => i.fingerprint);
  const parent = new Map(items.map((i) => [i.id, i.id]));
  const find = (x: string): string => {
    while (parent.get(x) !== x) x = parent.get(x)!;
    return x;
  };
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (similar(items[i].fingerprint!, items[j].fingerprint!)) parent.set(find(items[i].id), find(items[j].id));
    }
  }
  const groups = new Map<string, FamilyInput[]>();
  for (const it of items) {
    const r = find(it.id);
    groups.set(r, [...(groups.get(r) ?? []), it]);
  }
  const families: Family[] = [];
  const role: Record<string, FamilyRole> = {};
  const family_of: Record<string, string> = {};
  for (const it of inputs) {
    role[it.id] = "solo";
    family_of[it.id] = "solo";
  }
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const sorted = [...members].sort(
      (a, b) => (a.created_at ?? "9999").localeCompare(b.created_at ?? "9999") || a.id.localeCompare(b.id),
    );
    const founder = sorted[0];
    const name = `The ${founder.name} family`;
    families.push({ name, founder_id: founder.id, member_ids: sorted.map((m) => m.id) });
    for (const m of sorted) {
      role[m.id] = m.id === founder.id ? "founder" : "copy";
      family_of[m.id] = name;
    }
  }
  families.sort((a, b) => b.member_ids.length - a.member_ids.length || a.name.localeCompare(b.name));
  return { families, role, family_of };
}
