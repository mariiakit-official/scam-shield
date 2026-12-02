-- User feedback on risk ratings ("Was this rating right?"). Message text is stored ONLY when the user opts in.
CREATE TABLE dbo.RatingFeedback (
  seq              bigint IDENTITY(1,1) NOT NULL,
  id               nvarchar(36)  NOT NULL,
  created_date     datetime2(3)  NOT NULL,
  updated_date     datetime2(3)  NOT NULL,
  user_id          nvarchar(36)  NOT NULL,
  source           nvarchar(20)  NOT NULL,
  organization_id  nvarchar(36)  NULL,
  investigation_id nvarchar(36)  NULL,
  app_risk         nvarchar(40)  NOT NULL,
  user_risk        nvarchar(40)  NOT NULL,
  agrees           bit           NOT NULL,
  comment          nvarchar(max) NULL,
  finding_ids      nvarchar(max) NULL,
  engine_version   nvarchar(40)  NULL,
  ai_used          bit           NULL,
  message          nvarchar(max) NULL,
  sender           nvarchar(450) NULL,
  language         nvarchar(10)  NULL,
  status           nvarchar(20)  NULL,
  CONSTRAINT PK_RatingFeedback PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT CK_RatingFeedback_findings CHECK (finding_ids IS NULL OR ISJSON(finding_ids) = 1)
);
CREATE UNIQUE CLUSTERED INDEX CX_RatingFeedback_seq ON dbo.RatingFeedback (seq);
CREATE INDEX IX_RatingFeedback_user ON dbo.RatingFeedback (user_id, created_date);
