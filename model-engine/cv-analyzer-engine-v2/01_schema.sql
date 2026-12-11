-- =====================================================================
-- Skill Ontology schema (PostgreSQL 14+)
-- Source of truth for the skill tree. At runtime the engine does NOT query
-- this DB per skill: it loads a compiled JSON snapshot (see export step).
-- =====================================================================

CREATE TYPE node_kind     AS ENUM ('skill','tool','framework','language','category','competency','certification');
CREATE TYPE edge_relation AS ENUM ('is_a','part_of','implies','related');
CREATE TYPE alias_kind    AS ENUM ('preferred','alt','hidden','abbrev','manual','learned');

-- Every ontology build gets a version so scores can be traced to it
CREATE TABLE ontology_versions (
  id         SERIAL PRIMARY KEY,
  label      TEXT NOT NULL,                       -- e.g. 'esco-1.2.0+custom-3'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes      TEXT
);

-- ---------------------------------------------------------------------
-- NODES: one row per canonical concept (skill, tool, category, competency)
-- ---------------------------------------------------------------------
CREATE TABLE skill_nodes (
  id          BIGSERIAL PRIMARY KEY,
  key         TEXT NOT NULL UNIQUE,               -- stable slug: 'react', 'leadership'
  label       TEXT NOT NULL,                      -- display name
  kind        node_kind NOT NULL DEFAULT 'skill',
  domain      TEXT NOT NULL DEFAULT 'tech' CHECK (domain IN ('tech','soft','other')),
  source      TEXT NOT NULL,                      -- 'esco' | 'onet' | 'custom'
  esco_uri    TEXT UNIQUE,                        -- NULL for custom nodes
  description TEXT,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','pending_review','deprecated')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_nodes_kind_domain ON skill_nodes(kind, domain);

-- ---------------------------------------------------------------------
-- ALIASES: every surface form that should resolve to a node.
-- alias_norm is produced by the SAME normalizeTerm() used at runtime.
-- ---------------------------------------------------------------------
CREATE TABLE skill_aliases (
  id            BIGSERIAL PRIMARY KEY,
  node_id       BIGINT NOT NULL REFERENCES skill_nodes(id) ON DELETE CASCADE,
  alias         TEXT NOT NULL,                    -- raw form
  alias_norm    TEXT NOT NULL,                    -- normalized form (lookup key)
  lang          TEXT NOT NULL DEFAULT 'en',
  kind          alias_kind NOT NULL,
  needs_context BOOLEAN NOT NULL DEFAULT FALSE,   -- ambiguous: 'go','r','c','spring','swift'
  context_hints TEXT[],                           -- words that must appear nearby: {'golang','backend'}
  source        TEXT NOT NULL,
  UNIQUE (node_id, alias_norm)
);
-- NOT unique on alias_norm on purpose: one alias may map to several nodes (ambiguity)
CREATE INDEX idx_alias_norm ON skill_aliases(alias_norm);

-- ---------------------------------------------------------------------
-- EDGES: directed, SPECIFIC -> GENERAL.
--   src --is_a/part_of/implies--> dst  means: evidence of src gives evidence of dst
--   with strength = weight (0..1). 'related' is informational only (no inference).
-- Examples:  react --is_a--> frontend-frameworks (0.8)
--            conflict-resolution --part_of--> leadership (0.5)
--            postgresql --implies--> sql (0.8)
-- Weights are INITIAL GUESSES: calibrate them against your Gold Set.
-- ---------------------------------------------------------------------
CREATE TABLE skill_edges (
  id       BIGSERIAL PRIMARY KEY,
  src_id   BIGINT NOT NULL REFERENCES skill_nodes(id) ON DELETE CASCADE,
  dst_id   BIGINT NOT NULL REFERENCES skill_nodes(id) ON DELETE CASCADE,
  relation edge_relation NOT NULL,
  weight   REAL NOT NULL DEFAULT 0.5 CHECK (weight > 0 AND weight <= 1),
  source   TEXT NOT NULL,
  CHECK (src_id <> dst_id),
  UNIQUE (src_id, dst_id, relation)
);
CREATE INDEX idx_edges_src ON skill_edges(src_id);
CREATE INDEX idx_edges_dst ON skill_edges(dst_id);

-- ---------------------------------------------------------------------
-- ANCESTORS: precomputed transitive closure (max depth 4, cycle-safe).
-- weight = product of edge weights along the best path.
-- REFRESH MATERIALIZED VIEW CONCURRENTLY skill_ancestors; after each import.
-- ---------------------------------------------------------------------
CREATE MATERIALIZED VIEW skill_ancestors AS
WITH RECURSIVE walk(src_id, anc_id, depth, w, path) AS (
  SELECT src_id, dst_id, 1, weight::float8, ARRAY[src_id, dst_id]
  FROM skill_edges
  WHERE relation IN ('is_a','part_of','implies')
  UNION ALL
  SELECT w.src_id, e.dst_id, w.depth + 1, w.w * e.weight, w.path || e.dst_id
  FROM walk w
  JOIN skill_edges e ON e.src_id = w.anc_id
  WHERE e.relation IN ('is_a','part_of','implies')
    AND w.depth < 4
    AND NOT (e.dst_id = ANY (w.path))
)
SELECT src_id, anc_id, MIN(depth) AS depth, MAX(w) AS weight
FROM walk
GROUP BY src_id, anc_id;
CREATE UNIQUE INDEX idx_ancestors ON skill_ancestors(src_id, anc_id);

-- ---------------------------------------------------------------------
-- EMBEDDINGS: one vector per node per model (bi-encoder).
-- Plain REAL[] is enough for a few thousand nodes (load in memory at startup).
-- Switch to pgvector (vector(384)) only if the ontology grows large.
-- ---------------------------------------------------------------------
CREATE TABLE skill_embeddings (
  node_id    BIGINT NOT NULL REFERENCES skill_nodes(id) ON DELETE CASCADE,
  model      TEXT NOT NULL,                       -- e.g. 'multilingual-e5-small'
  dim        INT  NOT NULL,
  vec        REAL[] NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (node_id, model)
);

-- ---------------------------------------------------------------------
-- UNKNOWN TERMS: review queue. Every term the engine could not resolve is
-- logged here; a human maps it to a node / creates a node / ignores it.
-- This is the data flywheel that keeps the ontology current.
-- ---------------------------------------------------------------------
CREATE TABLE unknown_terms (
  id               BIGSERIAL PRIMARY KEY,
  term_norm        TEXT NOT NULL UNIQUE,
  example_raw      TEXT,
  example_context  TEXT,
  seen_count       INT NOT NULL DEFAULT 1,
  first_seen       TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen        TIMESTAMPTZ NOT NULL DEFAULT now(),
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','mapped','new_node','ignored')),
  resolved_node_id BIGINT REFERENCES skill_nodes(id)
);
CREATE INDEX idx_unknown_pending ON unknown_terms(status, seen_count DESC);

-- ---------------------------------------------------------------------
-- OCCUPATIONS (ESCO): needed for roadmap / skill-gap and role matching
-- ---------------------------------------------------------------------
CREATE TABLE occupations (
  id         BIGSERIAL PRIMARY KEY,
  esco_uri   TEXT NOT NULL UNIQUE,
  label      TEXT NOT NULL,
  isco_group TEXT
);
CREATE TABLE occupation_skills (
  occupation_id BIGINT NOT NULL REFERENCES occupations(id) ON DELETE CASCADE,
  node_id       BIGINT NOT NULL REFERENCES skill_nodes(id)  ON DELETE CASCADE,
  importance    TEXT NOT NULL CHECK (importance IN ('essential','optional')),
  PRIMARY KEY (occupation_id, node_id)
);
