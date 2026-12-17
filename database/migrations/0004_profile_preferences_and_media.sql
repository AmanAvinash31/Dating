ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS birth_date_visibility TEXT NOT NULL DEFAULT 'hidden'
    CHECK (birth_date_visibility IN ('hidden', 'age_only')),
  ADD COLUMN IF NOT EXISTS profile_completion SMALLINT NOT NULL DEFAULT 0
    CHECK (profile_completion BETWEEN 0 AND 100);

ALTER TABLE user_preferences
  ADD COLUMN IF NOT EXISTS interested_in TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS show_me BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE profile_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  moderation_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX profile_photos_user_idx ON profile_photos(user_id, created_at);
CREATE UNIQUE INDEX profile_photos_one_primary_idx ON profile_photos(user_id) WHERE is_primary = true;

CREATE INDEX app_users_active_dob_idx ON app_users(status, date_of_birth);
CREATE INDEX user_profiles_visibility_idx ON user_profiles(visibility);
