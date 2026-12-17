ALTER TABLE app_users
  ADD COLUMN staff_role TEXT NOT NULL DEFAULT 'member'
    CHECK (staff_role IN ('member', 'moderator', 'admin'));

CREATE TABLE moderation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_user_id UUID NOT NULL REFERENCES app_users(id),
  subject_user_id UUID NOT NULL REFERENCES app_users(id),
  photo_id UUID REFERENCES profile_photos(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('photo_approved', 'photo_rejected')),
  reason VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX moderation_events_created_idx ON moderation_events(created_at DESC);
CREATE INDEX moderation_events_subject_idx ON moderation_events(subject_user_id, created_at DESC);
