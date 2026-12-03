-- Completion scale ('pct' | 'steps' | 'levels' | 'stages' | 'none'), the leader's status as the
-- watcher shows it ('active' | 'dmca' | 'removed'), and the refresh cadence the watcher advertises.
ALTER TABLE extractions ADD COLUMN completion_scale TEXT;
ALTER TABLE extractions ADD COLUMN leader_status TEXT;
ALTER TABLE extractions ADD COLUMN claimed_refresh_minutes INTEGER;
