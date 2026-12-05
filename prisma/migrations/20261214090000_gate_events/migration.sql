-- Sign-up gate funnel events (gate shown / sign-up started / completed, per action).
CREATE TABLE "GateEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "path" TEXT NOT NULL DEFAULT '',
    "method" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GateEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GateEvent_createdAt_idx" ON "GateEvent"("createdAt");
CREATE INDEX "GateEvent_action_type_idx" ON "GateEvent"("action", "type");
