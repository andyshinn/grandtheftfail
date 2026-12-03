-- Completion scales differ by site ("77.4%", "4.5/6 port steps", "Stage 3 of 7", "Playable").
-- Keep the text the % was derived from next to the normalized number.
ALTER TABLE extractions ADD COLUMN leader_completion_raw TEXT;
