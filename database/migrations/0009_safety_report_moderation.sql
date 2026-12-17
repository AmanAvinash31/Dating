-- Extend safety reports with accountable staff review metadata.
ALTER TABLE safety_reports
  ADD COLUMN reviewed_by UUID REFERENCES app_users(id),
  ADD COLUMN reviewed_at TIMESTAMPTZ,
  ADD COLUMN resolution_note VARCHAR(1000);

ALTER TABLE moderation_events
  DROP CONSTRAINT moderation_events_action_check;

ALTER TABLE moderation_events
  ADD CONSTRAINT moderation_events_action_check
  CHECK (action IN (
    'photo_approved',
    'photo_rejected',
    'user_report_triage',
    'user_report_investigating',
    'user_report_actioned',
    'user_report_dismissed'
  ));

CREATE INDEX safety_reports_open_created_idx
  ON safety_reports(status, created_at)
  WHERE status IN ('open', 'triage', 'investigating');
