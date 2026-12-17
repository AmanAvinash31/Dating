CREATE TABLE user_swipes (
  actor_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  target_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('like', 'pass')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_user_id, target_user_id),
  CONSTRAINT no_self_swipe CHECK (actor_user_id <> target_user_id)
);
CREATE INDEX user_swipes_target_action_idx ON user_swipes(target_user_id, actor_user_id, action);

CREATE TABLE user_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_low_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  user_high_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT match_users_ordered CHECK (user_low_id < user_high_id),
  UNIQUE (user_low_id, user_high_id)
);
CREATE INDEX user_matches_low_created_idx ON user_matches(user_low_id, created_at DESC);
CREATE INDEX user_matches_high_created_idx ON user_matches(user_high_id, created_at DESC);
