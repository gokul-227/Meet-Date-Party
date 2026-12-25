ALTER TABLE "UserSettings"
  ADD COLUMN "measureReturns" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "firstHomeWeek" DATE,
  ADD COLUMN "returnedNextWeek" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "UserSettings_firstHomeWeek_idx" ON "UserSettings" ("firstHomeWeek");
