# Phase 8 local measurements

Local Docker Desktop reported release image sizes of 1.03 GB for the API, 1.17 GB for migration tooling and 103 MB for Nginx/static assets. These are image sizes, not measured runtime memory.

Run `npm run perf` after the database suite. Node 24.21, Windows 10.0.26200, i7-13700HX, PostgreSQL 18.7. The guarded runner uses 36 synthetic products, six categories, six suppliers, 78 movements and three users. Audit rows grew from 93 to 115. Each route had one warm-up and 20 timed loopback requests, concurrency one, including authentication checks and full response body consumption. Both runs had zero HTTP errors.

| Route            | Baseline median / p95 ms | Final median / p95 ms |
| ---------------- | -----------------------: | --------------------: |
| Product list     |            13.16 / 17.23 |         11.05 / 15.70 |
| Filtered list    |            12.30 / 15.94 |          8.22 / 10.14 |
| Detail           |              5.73 / 7.05 |           4.68 / 6.48 |
| Movement history |            10.68 / 12.18 |          9.47 / 13.91 |
| Dashboard        |            12.25 / 16.10 |         11.66 / 13.39 |
| Valuation        |             9.18 / 10.46 |          7.46 / 12.94 |
| CSV              |            10.08 / 10.98 |          9.23 / 11.62 |
| Audit list       |            10.07 / 11.19 |          9.58 / 11.60 |
| Users            |              8.14 / 9.69 |          8.50 / 10.36 |

EXPLAIN ANALYZE measured sequential scans for search (0.034 ms), category/supplier filtering (0.020), sorted low stock (0.044), dated and paged movements (0.071), valuation (0.036), ordered audit events (0.052) and admin filtering (0.010). PostgreSQL estimated 10 low-stock rows and found 12. No new index was justified at this size. Indexes carry storage and write costs. Full filtered totals, substring searches and deep offsets need representative larger data before changing plans. The shared pool has five connections; catalog relations are fetched per page with bounded queries. Durations varied in both directions. No throughput improvement is claimed.

The entry chunk changed from 410.14 to 410.98 kB (128.47 to 128.76 gzip). Dashboard charts remain lazy at 430.48 kB (122.81 gzip). Initial CSS was 22.53 kB. Browser instrumentation collects paint timings without a Lighthouse score. See [testing](TESTING.md) for coverage.
