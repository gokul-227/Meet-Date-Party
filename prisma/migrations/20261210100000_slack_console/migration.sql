-- Slack /mdp staff console: linked Slack users and one-time link codes.
CREATE TABLE "SlackIdentity" (
    "id" TEXT NOT NULL,
    "slackUserId" TEXT NOT NULL,
    "slackTeamId" TEXT NOT NULL DEFAULT '',
    "slackUsername" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    CONSTRAINT "SlackIdentity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SlackIdentity_slackUserId_key" ON "SlackIdentity"("slackUserId");
CREATE INDEX "SlackIdentity_userId_idx" ON "SlackIdentity"("userId");

CREATE TABLE "SlackLinkCode" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SlackLinkCode_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SlackLinkCode_codeHash_key" ON "SlackLinkCode"("codeHash");
CREATE INDEX "SlackLinkCode_userId_idx" ON "SlackLinkCode"("userId");
