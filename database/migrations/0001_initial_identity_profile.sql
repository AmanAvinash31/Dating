-- Initial relational foundation. Apply through a migration runner in deployment.
-- This migration intentionally avoids storing passwords, tokens, or identity documents.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email CITEXT UNIQUE,
  phone_e164 TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'suspended', 'closed')),
  date_of_birth DATE,
  age_assurance_status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (age_assurance_status IN ('not_started', 'pending', 'verified', 'failed', 'manual_review')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT app_users_contact_required CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL)
);

CREATE TABLE user_profiles (
  user_id UUID PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  display_name VARCHAR(60) NOT NULL,
  bio VARCHAR(1000),
  gender_identity TEXT,
  visibility TEXT NOT NULL DEFAULT 'discoverable'
    CHECK (visibility IN ('discoverable', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_preferences (
  user_id UUID PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  min_age SMALLINT NOT NULL DEFAULT 18 CHECK (min_age >= 18),
  max_age SMALLINT NOT NULL DEFAULT 99,
  max_distance_km SMALLINT NOT NULL DEFAULT 50 CHECK (max_distance_km BETWEEN 1 AND 500),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_preference_age_range CHECK (max_age >= min_age)
);

CREATE TABLE user_blocks (
  blocker_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  blocked_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_user_id, blocked_user_id),
  CONSTRAINT no_self_block CHECK (blocker_user_id <> blocked_user_id)
);

CREATE TABLE safety_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id UUID NOT NULL REFERENCES app_users(id),
  reported_user_id UUID NOT NULL REFERENCES app_users(id),
  category TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'triage', 'investigating', 'actioned', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT no_self_report CHECK (reporter_user_id <> reported_user_id)
);

CREATE INDEX safety_reports_status_created_idx ON safety_reports(status, created_at);
CREATE INDEX app_users_status_created_idx ON app_users(status, created_at);

-- CITEXT is required for case-insensitive email uniqueness.
CREATE EXTENSION IF NOT EXISTS citext;
