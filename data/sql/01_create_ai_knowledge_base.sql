-- Migration: 01_create_ai_knowledge_base.sql
-- Description: Creates the knowledge base table to store skills, job titles, and other entities extracted from parsed CVs. This table serves as the training data source for the AI's continuous learning engine.

CREATE TABLE IF NOT EXISTS public.ai_knowledge_base (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    entity_type TEXT NOT NULL, -- e.g., 'skill', 'job_title', 'industry'
    entity_name TEXT NOT NULL, -- e.g., 'React', 'Frontend Engineer'
    frequency INTEGER DEFAULT 1, -- Number of times this entity has been seen
    last_seen_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    
    CONSTRAINT ai_knowledge_base_unique_entity UNIQUE(entity_type, entity_name)
);

-- Enable RLS (Row Level Security) but allow service role access from backend
ALTER TABLE public.ai_knowledge_base ENABLE ROW LEVEL SECURITY;

-- Allow read access for everyone so the UI can query trending skills if needed
CREATE POLICY "Enable read access for all users" ON public.ai_knowledge_base
    FOR SELECT USING (true);

-- Allow insert/update for service role only (managed via backend KnowledgeTracker)
-- Since we use service_role key in the backend, RLS policies for INSERT/UPDATE aren't strictly required for it, 
-- but this ensures client-side users can't artificially inflate skill frequencies.

-- Create an index to quickly pull trending skills
CREATE INDEX idx_ai_knowledge_base_frequency ON public.ai_knowledge_base(entity_type, frequency DESC);
