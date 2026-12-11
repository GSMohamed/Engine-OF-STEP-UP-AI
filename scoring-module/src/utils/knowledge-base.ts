import type { ScoreModuleConfig } from '../types';
import { normalizeKeyword, normalizeText } from './text';

export interface KnowledgeBase {
    roleAliasToCanonical: Map<string, string>;
    skillAliasToCanonical: Map<string, string>;
    skillToFamily: Map<string, string>;
}

function buildAliasMap(aliases: Record<string, string[]>): Map<string, string> {
    const map = new Map<string, string>();
    for (const [canonical, values] of Object.entries(aliases)) {
        map.set(normalizeText(canonical), canonical);
        for (const alias of values || []) {
            map.set(normalizeText(alias), canonical);
        }
    }
    return map;
}

function buildFamilyMap(skillFamilies: Record<string, string[]>): Map<string, string> {
    const map = new Map<string, string>();
    for (const [family, skills] of Object.entries(skillFamilies)) {
        for (const skill of skills || []) {
            map.set(normalizeKeyword(skill), family);
            map.set(normalizeText(skill), family);
        }
    }
    return map;
}

// ── KnowledgeBase Cache ──────────────────────────────────────────────
const _kbCache = new Map<string, KnowledgeBase>();

function configCacheKey(config: ScoreModuleConfig): string {
    return JSON.stringify({
        ra: config.roleAliases,
        sa: config.skillAliases,
        sf: config.skillFamilies,
    });
}

export function buildKnowledgeBase(config: ScoreModuleConfig): KnowledgeBase {
    const key = configCacheKey(config);
    const cached = _kbCache.get(key);
    if (cached) return cached;

    const kb: KnowledgeBase = {
        roleAliasToCanonical: buildAliasMap(config.roleAliases),
        skillAliasToCanonical: buildAliasMap(config.skillAliases),
        skillToFamily: buildFamilyMap(config.skillFamilies),
    };
    _kbCache.set(key, kb);
    return kb;
}

/** Clear cached KnowledgeBase instances (useful for tests). */
export function clearKnowledgeBaseCache(): void {
    _kbCache.clear();
}

export function normalizeRole(roleTitle: string | undefined, kb: KnowledgeBase): string {
    const value = normalizeText(roleTitle || '');
    if (!value) return 'unknown';
    if (kb.roleAliasToCanonical.has(value)) return kb.roleAliasToCanonical.get(value) || 'unknown';

    for (const [alias, canonical] of kb.roleAliasToCanonical.entries()) {
        if (!alias) continue;
        if (value.includes(alias)) return canonical;
    }

    return normalizeKeyword(value);
}

export function normalizeSkill(skill: string, kb: KnowledgeBase): string {
    const normalized = normalizeText(skill);
    if (!normalized) return '';
    return kb.skillAliasToCanonical.get(normalized) || normalizeKeyword(normalized);
}

export function resolveSkillFamily(skill: string, kb: KnowledgeBase): string | null {
    const normalized = normalizeSkill(skill, kb);
    return kb.skillToFamily.get(normalized) || kb.skillToFamily.get(normalizeText(skill)) || null;
}
