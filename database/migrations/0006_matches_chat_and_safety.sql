ALTER TABLE user_matches
  ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'unmatched', 'blocked')),
  ADD COLUMN ended_by UUID REFERENCES app_users(id),
  ADD COLUMN ended_at TIMESTAMPTZ;

CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES user_matches(id) ON DELETE CASCADE,
  sender_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  CONSTRAINT chat_messages_sender_required CHECK (sender_user_id IS NOT NULL)
);
CREATE INDEX chat_messages_match_created_idx ON chat_messages(match_id, created_at DESC, id DESC);

CREATE TABLE chat_message_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
  reporter_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('harassment', 'scam', 'spam', 'sexual_content', 'threat', 'other')),
  details VARCHAR(1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (message_id, reporter_user_id)
);
