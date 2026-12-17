-- Privacy-conscious behavioral abuse signals. No raw IP addresses or message bodies are stored.
ALTER TABLE app_users
  ADD COLUMN trust_review_status TEXT NOT NULL DEFAULT 'clear'
    CHECK (trust_review_status IN ('clear', 'review_required', 'under_review', 'cleared', 'actioned'));

CREATE TABLE trust_activity_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('swipe', 'message')),
  event_hash CHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX trust_activity_user_time_idx
  ON trust_activity_events(user_id, event_type, created_at DESC);
CREATE INDEX trust_activity_cleanup_idx
  ON trust_activity_events(created_at);

CREATE TABLE trust_risk_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES app_users(id),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'investigating', 'cleared', 'actioned')),
  risk_score SMALLINT NOT NULL CHECK (risk_score BETWEEN 0 AND 100),
  signal_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  assigned_to UUID REFERENCES app_users(id),
  resolution_note VARCHAR(1000),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX trust_risk_one_open_case_per_user_idx
  ON trust_risk_cases(user_id) WHERE status IN ('open', 'investigating');
CREATE INDEX trust_risk_queue_idx ON trust_risk_cases(status, risk_score DESC, last_seen_at DESC);

CREATE TABLE trust_risk_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES trust_risk_cases(id),
  staff_user_id UUID NOT NULL REFERENCES app_users(id),
  action TEXT NOT NULL CHECK (action IN ('investigating', 'cleared', 'actioned')),
  note VARCHAR(1000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
