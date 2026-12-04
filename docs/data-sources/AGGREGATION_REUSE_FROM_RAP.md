# Aggregation Reuse from RemoteAIPlatform (RAP)

Studied 2026-12-04, read-only: `remote-ai-platform/apps/api/app/` (`domains/jobs/aggregators/*`, `domains/jobs/service.py`, `domains/jobs/repository.py`, `domains/jobs/source_policy.py`, `domains/tasks/{models,router}.py`, `worker/{celery_app,tasks,beat_lock}.py`).
This document reuses **patterns and code shape only**. It does not copy job data, user or customer data, env files or secrets.

## What RAP does (summary)
| Concern | RAP implementation | File |
|---|---|---|
| Connector contract | `BaseAggregator` ABC with `source_name` and `async fetch_jobs(limit) -> list[JobPostCreate]` (fetch + normalize in one step) | aggregators/base.py |
| Error taxonomy | `SourceFetchError` (transport/non-200/malformed; message is a redacted category, never a body) vs `SourceDisabledError` (not configured, e.g. no key); empty list = valid empty feed | base.py |
| Payload validation | `require_list(payload, key)`: an unexpected shape is a fetch error, not "0 items" | base.py |
| Normalization | `clean_text`, `clean_rich_text` (HTML to structured plain text), mojibake repair, NFC (not NFKC), canonical enum mapping (`normalize_job_type`) | base.py |
| Dedup / persistence | Upsert keyed on `external_id` (`ON CONFLICT DO UPDATE`). Bulk 500/statement on Postgres, with per-row fallback in a SAVEPOINT so one bad row never rolls back the source. Last-wins within a batch | repository.py, service.py |
| Incremental / expiry | `expire_unseen_jobs(source)` runs only after a **successful, non-empty, no-skip** fetch ("ING-01": an outage must not expire a whole source) | service.py |
| Sync metrics | Per-source `ApiSyncLog` (fetched/inserted/updated/status/duration); status SUCCESS/FAILED/DISABLED; partial save = FAILED | service.py |
| Source registry | `JobSource` table: `name`, `enabled`, `cron`, `max_per_run`, `rate_limit_per_minute`, `permission_confirmed`, `last_enqueued_at`. `ensure_sources()` auto-registers code-defined aggregators | domains/tasks/models.py |
| Checkpoints | `JobImportCheckpoint`: `cursor` JSON, `last_run_id`, `last_success_at`, `last_error`, `consecutive_failures` | models.py |
| Scheduling | Celery Beat `tick_schedule` every 60 s calls `due_sources()` (per-source cron via croniter) and enqueues `import_source` runs | worker/tasks.py, celery_app.py |
| Task runs | `TaskRun` (idempotency_key unique, attempts/max_attempts, next_retry_at, status QUEUED/RUNNING/RETRYING/DEAD), `DeadLetter` table, `requeue_stale`, `prune_runs` | models.py, tasks.py |
| Single scheduler | Postgres advisory lock in `beat_lock.py`: a second Beat exits | worker/beat_lock.py |
| Admin | `GET /sources`, `PATCH /sources/{name}` (enabled, cron validated, max_per_run, rate limit, permission_confirmed; audit event with reason and from/to diff), `POST /sources/{name}/run` (blocked with 409 unless `permission_confirmed`; audited) | domains/tasks/router.py |
| Licence policy | `source_policy.py`: a frozenset of sources barred from syndication/sitemap/notifications pending licence review | source_policy.py |
| Housekeeping | `maintain_catalogue` nightly: purge old imports, DB size budget trim | repository.py |

## Reuse principles for Meet-Date-Party
1. **Same connector contract, split into stages.** `class BaseConnector: source_id; kind in {place,event}; async fetch(cursor) -> RawBatch; normalize(raw) -> list[PlaceIn|EventIn]; validate()`. Keep RAP's `SourceFetchError` / `SourceDisabledError` semantics exactly.
2. **Reuse the text-cleaning helpers** (`clean_text`, `clean_rich_text`, mojibake repair, NFC). Port them into a shared `ingest/text.py`.
3. **Registry table = RAP `JobSource` plus licence fields**: add `license_code`, `attribution_text`, `share_alike`, `commercial_ok`, `cache_ttl`, `terms_url`, `terms_checked_at`, `coverage_cities[]`, `api_key_ref` (Infisical secret name only, never the value). Keep `permission_confirmed` and default it to **false** for new sources (RAP defaults to true; we are stricter because event terms are tighter).
4. **Two-level dedup.** (a) Within a source: upsert on `(source_id, source_record_id)`, as RAP does with `external_id`. (b) Across sources (new; RAP has no cross-source matching): an entity-resolution table `place_match` / `event_match` keyed on geohash-7 + normalized name trigram similarity + (for events) start-time window ±2 h + venue match. Low-confidence pairs go to the admin "Review duplicates" queue. Never merge share-alike (OSM/ODbL) fields into non-share-alike canonical rows without recording provenance per field.
5. **ING-01 expiry rule** applies as-is. Events also auto-expire at `end_time + grace`.
6. **Checkpoint cursor per source** for incremental sync: OSM replication sequence number, Ticketmaster `updatedSince`/page, iCal ETag/Last-Modified, Socrata `:updated_at`.
7. **Rate limits**: `rate_limit_per_minute` plus a per-day budget (Ticketmaster 5,000/day) enforced by a Redis token bucket. Honour `Retry-After` and 429. Back off exponentially using TaskRun retry fields.
8. **Celery topology**: reuse tick → enqueue → run → checkpoint, the advisory-lock single Beat, DeadLetter and requeue_stale. Put OSM bulk imports on a separate heavy queue (osm2pgsql runs as a subprocess/job, not inside the API worker).
9. **Admin parity with spec 6.5**: RAP already covers list/enable/cron/run-now/last sync/failures. Add: create source, key reference, duplicates review, coverage by city, imported-record browser, licence panel.
10. **Policy module**: generalize `source_policy.py` into licence-driven flags (`can_redistribute`, `requires_backlink`, `share_alike`), consumed by API serializers, sitemap and exports.
11. **Truthfulness**: as in RAP, a record exists only if a real fetch produced it. Seeds or demos must be flagged `is_sample=true` and hidden in production.

## Do not reuse
- Any RAP data, DB dumps, `.env`, Infisical/Render secret values, Stripe config, user tables.
- Job-specific fields (`job_type`, skills extraction, Google Jobs syndication logic).
- RAP's default `permission_confirmed=True`.

## Ranked zero-budget-first connector build order
1. **GeoNames dumps** – city gazetteer (seeds `city` table, timezones, alt names). Trivial, CC BY.
2. **Natural Earth** – country/admin polygons. One-off.
3. **OpenStreetMap via Geofabrik + osm2pgsql flex** – venue backbone for all 30 cities, with daily diffs.
4. **Wikidata** – enrichment (QIDs, websites, festivals, `P402` OSM relation for city bounds). CC0.
5. **Overture Maps Places** – fill restaurant/bar/cafe gaps, with cross-source dedup against OSM. CDLA/Apache per record.
6. **Organizer + venue submission connector** (first-party) – the only route to singles nights, speed dating and Asia/LatAm/Africa long-tail events.
7. **Ticketmaster Discovery** – first external event feed. Needs the owner to create a free key in Infisical. Respect the 5k/day budget and backlink rule.
8. **Municipal feeds** – Paris Que Faire (ODbL), NYC Parks + Permitted Events (Socrata), then Berlin/Melbourne/Toronto/Barcelona/Madrid after licence checks.
9. **Generic iCalendar connector** – venue/university/startup-hub feeds, each registered with publisher consent and licence.
10. **FSQ OS Places** – optional extra POI coverage (needs gated token).
11. **SeatGeek** – US/CA events, once terms are verified.
12. **Organizer OAuth connectors**: Eventbrite (org-scoped), Luma (organizer's Plus key), Meetup (organizer's Pro). Zero cost to us, but only for organizers who opt in.
13. **Partnership track (not zero budget)**: Resident Advisor, DICE, Shotgun, Bandsintown, Songkick, AllEvents, PredictHQ. Request approval; no scraping.
