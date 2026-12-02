/* Scam Shield — initial schema for Microsoft SQL Server (2016 or later).
   Applied by `npm run db:setup` / `npm run db:migrate`. You can also open this file in SSMS to read it.

   Conventions
   - id            nvarchar(36) UUID primary key (NONCLUSTERED); seq bigint IDENTITY is the clustered key
                   so rows are stored in insert order and ordering ties are stable.
   - *_date / *_at datetime2(3), always UTC.
   - JSON columns  nvarchar(max) with an ISJSON check.
   - Company data always carries organization_id → Organizations(id). The server checks membership
     and role on every request before it touches these tables (see shared/businessService.ts).
*/

/* ---------- Accounts (used by the server's auth module) ---------- */
CREATE TABLE dbo.Users (
  seq                bigint IDENTITY(1,1) NOT NULL,
  id                 nvarchar(36)  NOT NULL,
  email              nvarchar(320) NOT NULL,
  full_name          nvarchar(200) NOT NULL CONSTRAINT DF_Users_full_name DEFAULT N'',
  password_hash      nvarchar(300) NOT NULL,
  email_verified     bit           NOT NULL CONSTRAINT DF_Users_email_verified DEFAULT 0,
  preferred_language nvarchar(5)   NOT NULL CONSTRAINT DF_Users_lang DEFAULT N'en',
  created_date       datetime2(3)  NOT NULL CONSTRAINT DF_Users_created DEFAULT SYSUTCDATETIME(),
  updated_date       datetime2(3)  NOT NULL CONSTRAINT DF_Users_updated DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_Users PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT UQ_Users_email UNIQUE (email),
  CONSTRAINT CK_Users_lang CHECK (preferred_language IN (N'en', N'uk', N'es', N'pl', N'fr'))
);
CREATE UNIQUE CLUSTERED INDEX CX_Users_seq ON dbo.Users (seq);

CREATE TABLE dbo.Sessions (
  id           nvarchar(64) NOT NULL,          -- SHA-256 of the cookie token; the token itself is never stored
  user_id      nvarchar(36) NOT NULL,
  created_date datetime2(3) NOT NULL CONSTRAINT DF_Sessions_created DEFAULT SYSUTCDATETIME(),
  last_seen    datetime2(3) NOT NULL CONSTRAINT DF_Sessions_seen DEFAULT SYSUTCDATETIME(),
  expires_at   datetime2(3) NOT NULL,
  CONSTRAINT PK_Sessions PRIMARY KEY (id),
  CONSTRAINT FK_Sessions_Users FOREIGN KEY (user_id) REFERENCES dbo.Users (id) ON DELETE CASCADE
);
CREATE INDEX IX_Sessions_user ON dbo.Sessions (user_id);

CREATE TABLE dbo.AuthTokens (
  id           nvarchar(36) NOT NULL,
  user_id      nvarchar(36) NOT NULL,
  purpose      nvarchar(20) NOT NULL,
  token_hash   nvarchar(64) NOT NULL,
  expires_at   datetime2(3) NOT NULL,
  used_at      datetime2(3) NULL,
  attempts     int          NOT NULL CONSTRAINT DF_AuthTokens_attempts DEFAULT 0,
  created_date datetime2(3) NOT NULL CONSTRAINT DF_AuthTokens_created DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_AuthTokens PRIMARY KEY (id),
  CONSTRAINT FK_AuthTokens_Users FOREIGN KEY (user_id) REFERENCES dbo.Users (id) ON DELETE CASCADE,
  CONSTRAINT CK_AuthTokens_purpose CHECK (purpose IN (N'verify_email', N'reset_password'))
);
CREATE INDEX IX_AuthTokens_user ON dbo.AuthTokens (user_id, purpose);
GO

/* ---------- Companies ---------- */
CREATE TABLE dbo.Organizations (
  seq                bigint IDENTITY(1,1) NOT NULL,
  id                 nvarchar(36)  NOT NULL,
  created_date       datetime2(3)  NOT NULL,
  updated_date       datetime2(3)  NOT NULL,
  name               nvarchar(450) NOT NULL,
  description        nvarchar(max) NULL,
  status             nvarchar(40)  NOT NULL,
  created_by_user_id nvarchar(36)  NULL,
  retention_days     int           NULL,
  store_message_text bit           NULL,
  notifications      nvarchar(max) NULL,
  last_retention_run nvarchar(450) NULL,
  deleted_at         datetime2(3)  NULL,
  CONSTRAINT PK_Organizations PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT CK_Organizations_status CHECK (status IN (N'active', N'deleted')),
  CONSTRAINT CK_Organizations_notifications CHECK (ISJSON(notifications) = 1)
);
CREATE UNIQUE CLUSTERED INDEX CX_Organizations_seq ON dbo.Organizations (seq);
CREATE INDEX IX_Organizations_creator ON dbo.Organizations (created_by_user_id, status);

CREATE TABLE dbo.Memberships (
  seq             bigint IDENTITY(1,1) NOT NULL,
  id              nvarchar(36)  NOT NULL,
  created_date    datetime2(3)  NOT NULL,
  updated_date    datetime2(3)  NOT NULL,
  organization_id nvarchar(36)  NOT NULL,
  user_id         nvarchar(36)  NOT NULL,
  email           nvarchar(450) NULL,
  display_name    nvarchar(450) NULL,
  role            nvarchar(40)  NOT NULL,
  status          nvarchar(40)  NOT NULL,
  CONSTRAINT PK_Memberships PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT FK_Memberships_Organizations FOREIGN KEY (organization_id) REFERENCES dbo.Organizations (id),
  CONSTRAINT CK_Memberships_role CHECK (role IN (N'owner', N'admin', N'analyst', N'viewer')),
  CONSTRAINT CK_Memberships_status CHECK (status IN (N'active'))
);
CREATE UNIQUE CLUSTERED INDEX CX_Memberships_seq ON dbo.Memberships (seq);
CREATE INDEX IX_Memberships_org_user ON dbo.Memberships (organization_id, user_id, status);
CREATE INDEX IX_Memberships_user ON dbo.Memberships (user_id, status);

CREATE TABLE dbo.Invitations (
  seq                 bigint IDENTITY(1,1) NOT NULL,
  id                  nvarchar(36)  NOT NULL,
  created_date        datetime2(3)  NOT NULL,
  updated_date        datetime2(3)  NOT NULL,
  organization_id     nvarchar(36)  NOT NULL,
  organization_name   nvarchar(450) NULL,
  email               nvarchar(450) NOT NULL,
  role                nvarchar(40)  NOT NULL,
  token_hash          nvarchar(450) NOT NULL,   -- SHA-256 of the invitation token
  status              nvarchar(40)  NOT NULL,
  expires_at          datetime2(3)  NOT NULL,
  invited_by_user_id  nvarchar(36)  NULL,
  invited_by_name     nvarchar(450) NULL,
  accepted_by_user_id nvarchar(36)  NULL,
  accepted_at         datetime2(3)  NULL,
  revoked_at          datetime2(3)  NULL,
  CONSTRAINT PK_Invitations PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT FK_Invitations_Organizations FOREIGN KEY (organization_id) REFERENCES dbo.Organizations (id),
  CONSTRAINT CK_Invitations_role CHECK (role IN (N'admin', N'analyst', N'viewer')),
  CONSTRAINT CK_Invitations_status CHECK (status IN (N'pending', N'accepted', N'revoked', N'expired', N'declined'))
);
CREATE UNIQUE CLUSTERED INDEX CX_Invitations_seq ON dbo.Invitations (seq);
CREATE UNIQUE INDEX UX_Invitations_token ON dbo.Invitations (token_hash);
CREATE INDEX IX_Invitations_org ON dbo.Invitations (organization_id, status);
CREATE INDEX IX_Invitations_email ON dbo.Invitations (email, status);
GO

/* ---------- Investigations, bulk batches, cases ---------- */
CREATE TABLE dbo.Batches (
  seq                bigint IDENTITY(1,1) NOT NULL,
  id                 nvarchar(36)  NOT NULL,
  created_date       datetime2(3)  NOT NULL,
  updated_date       datetime2(3)  NOT NULL,
  organization_id    nvarchar(36)  NOT NULL,
  filename           nvarchar(450) NULL,
  output_language    nvarchar(40)  NULL,
  total              int           NULL,
  processed          int           NULL,
  failed             int           NULL,
  skipped            int           NULL,
  status             nvarchar(40)  NOT NULL,
  items              nvarchar(max) NULL,
  created_by_user_id nvarchar(36)  NULL,
  created_by_name    nvarchar(450) NULL,
  CONSTRAINT PK_Batches PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT FK_Batches_Organizations FOREIGN KEY (organization_id) REFERENCES dbo.Organizations (id),
  CONSTRAINT CK_Batches_status CHECK (status IN (N'queued', N'processing', N'completed', N'completed_with_errors')),
  CONSTRAINT CK_Batches_items CHECK (ISJSON(items) = 1)
);
CREATE UNIQUE CLUSTERED INDEX CX_Batches_seq ON dbo.Batches (seq);
CREATE INDEX IX_Batches_org ON dbo.Batches (organization_id, created_date);

CREATE TABLE dbo.Investigations (
  seq                  bigint IDENTITY(1,1) NOT NULL,
  id                   nvarchar(36)  NOT NULL,
  created_date         datetime2(3)  NOT NULL,
  updated_date         datetime2(3)  NOT NULL,
  organization_id      nvarchar(36)  NOT NULL,
  source               nvarchar(40)  NULL,
  batch_id             nvarchar(36)  NULL,
  message              nvarchar(max) NULL,
  message_stored       bit           NULL,
  sender               nvarchar(450) NULL,
  content_hash         nvarchar(450) NULL,
  risk_category        nvarchar(40)  NOT NULL,
  investigation_status nvarchar(40)  NULL,
  summary              nvarchar(max) NULL,
  report               nvarchar(max) NULL,
  output_language      nvarchar(40)  NULL,
  created_by_user_id   nvarchar(36)  NULL,
  created_by_name      nvarchar(450) NULL,
  CONSTRAINT PK_Investigations PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT FK_Investigations_Organizations FOREIGN KEY (organization_id) REFERENCES dbo.Organizations (id),
  CONSTRAINT CK_Investigations_source CHECK (source IN (N'single', N'bulk')),
  CONSTRAINT CK_Investigations_risk CHECK (risk_category IN (N'Low Risk', N'Medium Risk', N'High Risk', N'Insufficient Evidence')),
  CONSTRAINT CK_Investigations_status CHECK (investigation_status IN (N'Completed', N'Partial Result', N'Failed')),
  CONSTRAINT CK_Investigations_report CHECK (ISJSON(report) = 1)
);
CREATE UNIQUE CLUSTERED INDEX CX_Investigations_seq ON dbo.Investigations (seq);
CREATE INDEX IX_Investigations_org_date ON dbo.Investigations (organization_id, created_date);
CREATE INDEX IX_Investigations_org_hash ON dbo.Investigations (organization_id, content_hash);

CREATE TABLE dbo.Cases (
  seq                 bigint IDENTITY(1,1) NOT NULL,
  id                  nvarchar(36)  NOT NULL,
  created_date        datetime2(3)  NOT NULL,
  updated_date        datetime2(3)  NOT NULL,
  organization_id     nvarchar(36)  NOT NULL,
  title               nvarchar(450) NOT NULL,
  description         nvarchar(max) NULL,
  investigation_id    nvarchar(36)  NULL,       -- no FK: retention may remove old investigations of closed cases
  priority            nvarchar(40)  NULL,
  status              nvarchar(40)  NOT NULL,
  assigned_to_user_id nvarchar(36)  NULL,
  assigned_to_name    nvarchar(450) NULL,
  resolution          nvarchar(max) NULL,
  closed_at           datetime2(3)  NULL,
  created_by_user_id  nvarchar(36)  NULL,
  created_by_name     nvarchar(450) NULL,
  CONSTRAINT PK_Cases PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT FK_Cases_Organizations FOREIGN KEY (organization_id) REFERENCES dbo.Organizations (id),
  CONSTRAINT CK_Cases_priority CHECK (priority IN (N'low', N'medium', N'high', N'critical')),
  CONSTRAINT CK_Cases_status CHECK (status IN (N'new', N'under_review', N'action_required', N'resolved', N'closed'))
);
CREATE UNIQUE CLUSTERED INDEX CX_Cases_seq ON dbo.Cases (seq);
CREATE INDEX IX_Cases_org_date ON dbo.Cases (organization_id, created_date);
CREATE INDEX IX_Cases_org_assignee ON dbo.Cases (organization_id, assigned_to_user_id);

CREATE TABLE dbo.CaseNotes (
  seq             bigint IDENTITY(1,1) NOT NULL,
  id              nvarchar(36)  NOT NULL,
  created_date    datetime2(3)  NOT NULL,
  updated_date    datetime2(3)  NOT NULL,
  organization_id nvarchar(36)  NOT NULL,
  case_id         nvarchar(36)  NOT NULL,
  [text]          nvarchar(max) NOT NULL,
  author_user_id  nvarchar(36)  NULL,
  author_name     nvarchar(450) NULL,
  CONSTRAINT PK_CaseNotes PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT FK_CaseNotes_Organizations FOREIGN KEY (organization_id) REFERENCES dbo.Organizations (id),
  CONSTRAINT FK_CaseNotes_Cases FOREIGN KEY (case_id) REFERENCES dbo.Cases (id) ON DELETE CASCADE
);
CREATE UNIQUE CLUSTERED INDEX CX_CaseNotes_seq ON dbo.CaseNotes (seq);
CREATE INDEX IX_CaseNotes_case ON dbo.CaseNotes (organization_id, case_id);

CREATE TABLE dbo.AuditEvents (
  seq             bigint IDENTITY(1,1) NOT NULL,
  id              nvarchar(36)  NOT NULL,
  created_date    datetime2(3)  NOT NULL,
  updated_date    datetime2(3)  NOT NULL,
  organization_id nvarchar(36)  NOT NULL,
  actor_user_id   nvarchar(36)  NULL,
  actor_name      nvarchar(450) NULL,
  [action]        nvarchar(450) NOT NULL,
  target_type     nvarchar(450) NULL,
  target_id       nvarchar(36)  NULL,
  detail          nvarchar(max) NULL,
  CONSTRAINT PK_AuditEvents PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT FK_AuditEvents_Organizations FOREIGN KEY (organization_id) REFERENCES dbo.Organizations (id),
  CONSTRAINT CK_AuditEvents_detail CHECK (ISJSON(detail) = 1)
);
CREATE UNIQUE CLUSTERED INDEX CX_AuditEvents_seq ON dbo.AuditEvents (seq);
CREATE INDEX IX_AuditEvents_org_date ON dbo.AuditEvents (organization_id, created_date);
CREATE INDEX IX_AuditEvents_target ON dbo.AuditEvents (organization_id, target_type, target_id);
GO

/* ---------- Personal workspace ---------- */
CREATE TABLE dbo.PersonalInvestigations (
  seq                  bigint IDENTITY(1,1) NOT NULL,
  id                   nvarchar(36)  NOT NULL,
  created_date         datetime2(3)  NOT NULL,
  updated_date         datetime2(3)  NOT NULL,
  owner_user_id        nvarchar(36)  NOT NULL,
  message              nvarchar(max) NULL,       -- empty unless the user chose to store the text
  message_stored       bit           NULL,
  sender               nvarchar(450) NULL,
  risk_category        nvarchar(40)  NULL,
  investigation_status nvarchar(40)  NULL,
  summary              nvarchar(max) NULL,
  report               nvarchar(max) NULL,
  output_language      nvarchar(40)  NULL,
  redactions_applied   int           NULL,
  CONSTRAINT PK_PersonalInvestigations PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT CK_PersonalInvestigations_report CHECK (ISJSON(report) = 1)
);
CREATE UNIQUE CLUSTERED INDEX CX_PersonalInvestigations_seq ON dbo.PersonalInvestigations (seq);
CREATE INDEX IX_PersonalInvestigations_owner ON dbo.PersonalInvestigations (owner_user_id, created_date);

CREATE TABLE dbo.UsageCounters (
  seq          bigint IDENTITY(1,1) NOT NULL,
  id           nvarchar(36)  NOT NULL,
  created_date datetime2(3)  NOT NULL,
  updated_date datetime2(3)  NOT NULL,
  [key]        nvarchar(450) NOT NULL,          -- e.g. personal:user:<id>:2026-11-23 (daily quota)
  [count]      int           NOT NULL,
  CONSTRAINT PK_UsageCounters PRIMARY KEY NONCLUSTERED (id),
  CONSTRAINT UQ_UsageCounters_key UNIQUE ([key])
);
CREATE UNIQUE CLUSTERED INDEX CX_UsageCounters_seq ON dbo.UsageCounters (seq);
