# Local photo checks

Apply dating migration 010 before updating the service. In Configuration, Local dating photo checks defaults to off. Switching it off leaves pending uploads for staff and stops the next batch. It does not undo earlier decisions. The VM job worker checks up to three previously unchecked pending photos per loop, oldest first, one at a time under a database advisory lock. The queue includes existing uploads. A busy worker can delay publication. The worker needs the read-only dating media volume.

Only dating profile photos have a separate pending photo queue. Social media uses READY storage. Event and venue approval covers entire submissions. These workflows, verification requests, age gates, abuse reporting, blocks and staff actions stay independent.

The model cannot establish age, identity, consent or known abuse. A new image always needs staff clearance. Only a byte-for-byte match to a currently approved image with an existing staff approval audit event for the same active adult account can publish automatically. Reports or blocks prevent this. The default minimum neutral score is 99%. A hentai or porn score of at least 98% sends the image to priority review without deleting it. Staff can adjust both thresholds. Other results, including unreadable images, invalid model files and inference exceeding eight seconds, wait for staff. Failed checks are recorded once, with null scores. Database outages leave the queue pending.

In Dating safety, use the photo decision filter to find priority, doubtful or safe checks and approve or reject them. The original decision stays in audit_events. Scores follow the NSFWJS order of drawing, hentai, neutral, porn and sexy. Staff decisions take precedence. For rollback, disable checks, restore the previous service and worker, then drop photo_checks. Audit events remain.

## Model and resource measurements

[NSFWJS MobileNet V2](https://github.com/infinitered/nsfwjs/tree/master/models/mobilenet_v2) under the [MIT licence](https://github.com/infinitered/nsfwjs/blob/master/LICENSE) ships in scripts/photo with its licence. infer.cjs checks SHA-256 for both model.json and the weight shard before using TensorFlow.js CPU. The Docker runtime copies scripts and dependencies. No network or vendor credentials are needed. Each child exits after one image.

Three cold runs on the Mac in linux/arm64 node:24-alpine with one CPU and a 380 MiB container limit used a solid blue synthetic 1200 × 1600 WebP. BusyBox time -v measured the complete inference child including startup, decoding and model load.

| Run | Wall seconds | Peak RSS KiB |
| --- | ---: | ---: |
| 1 | 1.30 | 135184 |
| 2 | 1.34 | 138996 |
| 3 | 1.30 | 136476 |

These figures exclude the existing worker, file lookup and database queries. The parent bounds input at 8 MB.
