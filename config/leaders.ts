// Alias map that normalizes each watcher's "port leader" label.
// Keys are compared after lowercasing and dropping everything except letters and digits,
// so "VIctory NVIDIA", "victory-nvidia" and "VIctory_NVIDIA" all match "victorynvidia".

export const LEADER_ALIASES: Record<string, string> = {
  victorynvidia: "VIctory-NVIDIA",
  victorynv: "VIctory-NVIDIA",
  victory: "VIctory",
  victoryxmem: "VIctory-xmem",
  victoryrdna: "VIctory-RDNA",
  victory7900xtx: "VIctory-7900XTX",
  vicetay: "Vice-Tay",
  victorywindows: "Vice-Tay", // published under this name until 25 Nov 2026
  cgbj: "CGBJ",
  kelvaroq: "Kelvaroq",
  uilian: "Uilian",
  vitoriabr: "Uilian",
  xcl: "XCL",
  leonida: "Leonida",
  mandy: "Leonida",
  hyphennn: "hyphennn",
  belobug: "Belobug",
  omonkey: "omonkey",

  // Added with the December 2026 roster (spellings seen across the new watchers).
  marvisakvictory: "VIctory",
  projectvictory: "VIctory",
  victoryfork: "hyphennn", // fxceless/victory-fork, Hyphen's fork
  victoryforkhyphennn: "hyphennn",
  hyphen: "hyphennn",
  cgbjfork: "CGBJ",
  cgbjcoolfox: "CGBJ",
  cgbjprivate: "CGBJ",
  coolfox: "CGBJ",
  // not cgbjvictory: on gtapcport.org that is JordanFromIT's separate fork
  xcltranslationlayer: "XCL",
  xclivall: "XCL",
  projectleonida: "Leonida",
  leonidacontinued: "Leonida", // ubiquitarianism/leonida, the continuation after the takedown
  leonidace: "Leonida CE", // IAmNotSiob/leonida-ce, a different author
  belobugamd: "Belobug",
  belobugbuild: "Belobug",
  belobugamdbuild: "Belobug",
  belobugvictoryamd: "Belobug",
  victorybelobugamd: "Belobug",
  omonkeybuild: "omonkey",
  zettrox: "ZETTROX",
  ztrx: "ZETTROX",
  zettroxztrx: "ZETTROX",
  dexnom: "DexNom",
  dexnomraytime: "DexNom",
  dexnomruntime: "DexNom",
  whiplash: "DexNom",
  whiplashdexnomraytime: "DexNom",
  foxhound: "foxhound", // as the PortWatch VI board spells it
  scarlettport: "ScarlettPort",
  revictory: "ReVIctory",
  fivestarrecomp: "Five Star Recomp",
  openscarlettce: "OpenScarlett CE",
  openscarlettcommunityedition: "OpenScarlett CE",
  projectneptune: "Project Neptune VI",
  projectneptunevi: "Project Neptune VI",
};

export function leaderKey(label: string): string {
  return label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
}

export function normalizeLeader(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;
  return LEADER_ALIASES[leaderKey(trimmed)] ?? trimmed;
}
