// ──────────────────────────────────────────────────────────────────────────────
//  Skill Trie (Word-level Prefix Tree)
//  Replaces the O(N*M*L) n-gram loops with a single text sweep.
//  Memory: ~10-15 MB for the full ontology. Lookup: O(text_words).
// ──────────────────────────────────────────────────────────────────────────────

import { getSkillOntologyEntries } from '../skill-ontology';

export class TrieNode {
  children: Map<string, TrieNode> = new Map();
  canonical: string | null = null;
}

function normalizeWords(text: string): string[] {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF\s+#._/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(w => w.length > 0);
}

export class SkillTrie {
  root = new TrieNode();

  addSkill(canonical: string, aliases: string[]) {
    for (const alias of aliases) {
      const words = normalizeWords(alias);
      if (!words.length) continue;
      let node = this.root;
      for (const w of words) {
        if (!node.children.has(w)) node.children.set(w, new TrieNode());
        node = node.children.get(w)!;
      }
      node.canonical = canonical;
    }
  }

  extract(text: string): Set<string> {
    const words = normalizeWords(text);
    const found = new Set<string>();
    let i = 0;
    while (i < words.length) {
      let node: TrieNode | undefined = this.root;
      let j = i;
      let lastMatchCanonical: string | null = null;
      let lastMatchJ = -1;
      while (j < words.length && node) {
        node = node.children.get(words[j]);
        if (!node) break;
        if (node.canonical !== null) {
          lastMatchCanonical = node.canonical;
          lastMatchJ = j;
        }
        j++;
      }
      if (lastMatchCanonical && lastMatchJ >= i) {
        found.add(lastMatchCanonical);
        i = lastMatchJ + 1; // skip past longest match
      } else {
        i++;
      }
    }
    return found;
  }
}

// ── Singleton (lazy init) ─────────────────────────────────────────────────
let globalTrie: SkillTrie | null = null;

export function getGlobalSkillTrie(): SkillTrie {
  if (!globalTrie) {
    globalTrie = new SkillTrie();
    const entries = getSkillOntologyEntries();
    for (const entry of entries) {
      globalTrie.addSkill(entry.canonical, entry.aliases);
    }
  }
  return globalTrie;
}
