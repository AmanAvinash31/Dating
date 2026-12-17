ALTER TABLE profile_photos
  ADD COLUMN uploaded_at TIMESTAMPTZ,
  ADD COLUMN moderation_reviewed_at TIMESTAMPTZ,
  ADD COLUMN moderation_reviewer_id UUID REFERENCES app_users(id),
  ADD COLUMN moderation_reason VARCHAR(500);

CREATE INDEX profile_photos_pending_review_idx
  ON profile_photos(moderation_status, uploaded_at)
  WHERE uploaded_at IS NOT NULL;
