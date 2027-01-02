-- "From around the web" (docs/ops/WEB_POSTS.md): outside feeds, their posts and the staff block list. Additive: three new
-- tables, nothing else changes. Rollback: DROP TABLE "WebPost", "WebFeed", "WebBlock";
SET LOCAL lock_timeout = '2s';

-- CreateTable
CREATE TABLE "WebFeed" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "homepage" TEXT NOT NULL DEFAULT '',
    "license" TEXT NOT NULL DEFAULT '',
    "licenseUrl" TEXT NOT NULL DEFAULT '',
    "attribution" TEXT NOT NULL DEFAULT '',
    "termsUrl" TEXT NOT NULL DEFAULT '',
    "termsCheckedAt" TIMESTAMP(3),
    "language" TEXT NOT NULL DEFAULT '',
    "topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "requireTopic" BOOLEAN NOT NULL DEFAULT true,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "intervalMinutes" INTEGER NOT NULL DEFAULT 120,
    "maxItems" INTEGER NOT NULL DEFAULT 40,
    "etag" TEXT NOT NULL DEFAULT '',
    "lastModified" TEXT NOT NULL DEFAULT '',
    "lastFetchedAt" TIMESTAMP(3),
    "nextFetchAt" TIMESTAMP(3),
    "lastStatus" TEXT NOT NULL DEFAULT 'NEVER',
    "lastError" TEXT NOT NULL DEFAULT '',
    "failures" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebFeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebPost" (
    "id" TEXT NOT NULL,
    "feedId" TEXT NOT NULL,
    "urlHash" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL DEFAULT '',
    "author" TEXT NOT NULL DEFAULT '',
    "authorUrl" TEXT NOT NULL DEFAULT '',
    "language" TEXT NOT NULL DEFAULT '',
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cityIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "hiddenReason" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebBlock" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebBlock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WebFeed_key_key" ON "WebFeed"("key");

-- CreateIndex
CREATE INDEX "WebFeed_enabled_nextFetchAt_idx" ON "WebFeed"("enabled", "nextFetchAt");

-- CreateIndex
CREATE UNIQUE INDEX "WebPost_urlHash_key" ON "WebPost"("urlHash");

-- CreateIndex
CREATE INDEX "WebPost_hidden_publishedAt_idx" ON "WebPost"("hidden", "publishedAt");

-- CreateIndex
CREATE INDEX "WebPost_feedId_publishedAt_idx" ON "WebPost"("feedId", "publishedAt");

-- CreateIndex
CREATE INDEX "WebPost_cityIds_idx" ON "WebPost" USING GIN ("cityIds");

-- CreateIndex
CREATE INDEX "WebPost_topics_idx" ON "WebPost" USING GIN ("topics");

-- CreateIndex
CREATE UNIQUE INDEX "WebBlock_kind_value_key" ON "WebBlock"("kind", "value");

-- AddForeignKey
ALTER TABLE "WebPost" ADD CONSTRAINT "WebPost_feedId_fkey" FOREIGN KEY ("feedId") REFERENCES "WebFeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

