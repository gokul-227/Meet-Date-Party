-- Image credits for licensed photos, city hero images and the AI cover library.
ALTER TABLE "Venue" ADD COLUMN "imageCredit" JSONB;
ALTER TABLE "Event" ADD COLUMN "imageCredit" JSONB;
ALTER TABLE "City" ADD COLUMN "imageUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "City" ADD COLUMN "imageCredit" JSONB;

CREATE TABLE "AiCover" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "citySlug" TEXT,
    "slot" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "alt" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiCover_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AiCover_key_key" ON "AiCover"("key");
CREATE INDEX "AiCover_category_idx" ON "AiCover"("category");
