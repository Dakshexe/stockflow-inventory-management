# 150 StockFlow questions

Cover the answer, speak for 30 seconds, then open the linked source tour. Questions 1–75 establish fundamentals. Each later topic progresses from recall to application and trade-offs.

## Workspace and architecture

1. **What did the first checkpoint establish?** Two private ESM workspaces, shared style tooling, tracking markers and the design documents.

2. **How can you prove workspace membership?** Run npm ls --workspaces --depth=0 and inspect the local backend and frontend links.

3. **Why declare type in each manifest?** Node uses the nearest package scope when interpreting a .js file.

4. **What does the lockfile preserve?** Resolved dependency versions and integrity information, including workspace links.

5. **What does lint cover?** Handwritten JavaScript and JSX, including release scripts.

6. **How does the SPA resolve unknown pages?** The authenticated catch-all offers a return link.

7. **Why a layered monolith?** One API deployable can apply cross-domain rules in one database transaction.

8. **What should a controller know?** HTTP inputs, the authenticated actor, the service to call and the response shape.

9. **Why pass a transaction client to a repository?** Queries using an independent client would escape the service's transaction.

10. **Where would a duplicate-SKU error become an HTTP status?** Classify the database collision in the backend and translate the domain conflict in the centralized HTTP error path.

## Identity and access

11. **Which role can register publicly?** Registration creates VIEWER and rejects privileged fields.

12. **What does bcrypt store?** A salted, deliberately expensive password hash for verification during login.

13. **How do you avoid account enumeration at login?** Use the same outward error for unknown email and wrong password and consider comparable verification work.

14. **What should an access JWT contain?** Minimal identity/session identifiers plus bounded expiry and verified issuer/audience claims. The server checks current state.

15. **Why keep access lifetime short?** It limits the window for misuse if a token leaks.

16. **Why use a random refresh secret?** The server can track one-time use without embedding identity details in the client-held value.

17. **Why store its digest?** A stolen token-table value cannot be submitted as the original high-entropy secret.

18. **When is rotation atomic?** Exactly one transaction consumes the old record and creates its successor. Competing attempts cannot both win.

19. **What does replay indicate?** A used secret was presented again, possibly through theft or a client race. Revoke the family.

20. **How do tabs refresh?** A per-tab promise shares work and Web Locks serialize cross-tab cookie exchanges.

21. **What does HttpOnly protect?** JavaScript cannot read the cookie. Scripts on the page may still send requests.

22. **Why check Origin and a custom header?** Cookies travel automatically. Exact origin and required non-simple header checks constrain unsafe browser requests.

23. **What is the difference between 401 and 403?** Missing/invalid authentication gets 401. Forbidden access with known identity gets 403. Origin policy can also reject with 403.

24. **How does demotion take effect?** Resolve the active user and current role server-side for each protected operation.

25. **What should request logs include?** Request identifier, route template, status and duration. Exclude cookies, credentials and sensitive bodies.

## Catalog and schema

26. **Why keep a product UUID and a SKU?** Relations use stable identity while humans search and exchange a business identifier.

27. **Can two requests pass a prior SKU lookup?** Yes. Enforce uniqueness in the database and translate the losing insert to a conflict.

28. **Why canonicalize SKU first?** Case and surrounding spaces should not create multiple identities for one item.

29. **Why store exact decimals?** Currency arithmetic must preserve decimal precision. Binary floats can introduce errors.

30. **What prevents a missing supplier?** A required foreign key. Service-level checks additionally require the supplier to be active.

31. **Why archive products?** Movements keep a valid product reference for later reconciliation.

32. **Why require zero stock before archive?** Archiving a stocked product would remove real units from active inventory totals.

33. **Can a category with active products be archived?** The rule returns a conflict until the products are reassigned or archived.

34. **How can archive and assignment race?** Each might validate a stale state. Serialize both operations on the same parent row.

35. **What is the low-stock boundary?** Positive stock at or below reorder level. Zero is a distinct out-of-stock state.

36. **How should page order handle equal names?** Add product id as a deterministic tie-breaker.

37. **Which fields are forbidden on ordinary product edit?** Stock quantity, actor and server-maintained identifiers/timestamps are controlled elsewhere.

38. **Why index productId and time together on movements?** Product history filters by ID and usually reads newest events first.

39. **What is an audit log for?** A history of permitted business actions, including non-stock events such as role changes.

40. **Why can an audit actor be nullable?** System-generated events may have no human actor. Stock movements still require an attributed actor.

## Inventory correctness

41. **What does atomicity buy here?** Quantity update and movement insertion commit or roll back together.

42. **Can a transaction alone prevent stale decisions?** At ordinary read-committed isolation, the read/compute/write sequence still needs a lock or conditional update.

43. **Why lock before reading the balance?** A competing issuer must base its decision on the committed quantity after the previous writer finishes.

44. **Do unrelated products wait on that row lock?** Separate product rows can generally proceed independently.

45. **How does an adjustment differ from receipt?** The operator supplies a counted target. The service derives its signed difference.

46. **How is opening inventory attributed?** Create the product at zero and record a separate receipt.

47. **What prevents negative quantity if service validation fails?** A database CHECK rejects a negative balance and the transaction rolls back.

48. **How do you prove ledger arithmetic?** Check previousQuantity + delta = updatedQuantity, including negative OUT deltas.

49. **Why capture a reason?** It distinguishes a receipt, customer issue or recount and supports operational review.

50. **What shows correct contention handling?** Two simultaneous issues of the last unit yield one commit, one conflict, zero units and one new movement.

51. **How do you test rollback?** Induce a movement insert failure after the balance write and query both tables independently after the request fails.

52. **Does changeStock automatically retry a write conflict?** It maps P2034 to a conflict and leaves review to the caller.

53. **Why avoid automatic retry after a lost response?** The server may already have committed. StockFlow retains the original key and payload for a deliberate retry.

54. **What alternative avoids explicit initial row locking?** An atomic conditional balance update with returned values, inside the same transaction as the ledger insert.

55. **Why avoid HTTP calls inside the transaction?** They extend lock duration and add failures unrelated to the database write.

## Client and reporting

56. **Where does form state belong?** Local to the form via React Hook Form. Send validated data through the API client.

57. **Why validate on both ends?** Browser validation speeds feedback. Server validation covers every caller.

58. **What belongs in a product query key?** Search, filters, page, size and sort, scoped to the current session where needed.

59. **What must a successful stock mutation refresh?** Product balance/detail, product lists, movements, dashboard and affected reports.

60. **Why clear cached data on logout?** A following user on the same browser should not see a previous user's private data.

61. **How do route guards help?** They guide navigation and avoid unusable controls. The API still enforces each permission.

62. **How is current valuation calculated?** Sum active quantity multiplied by current unit cost using decimal arithmetic.

63. **How can the low-stock and out counts avoid overlap?** Require a positive quantity for low and exactly zero for out.

64. **What should category distribution count?** The chart counts active products by category. Units by category would answer another question.

65. **Why use an exclusive end date?** Adjacent time windows do not double-count events at the boundary.

66. **Does the dashboard date filter change valuation?** Only trend and recent movement rows follow the date range.

67. **Is ordinary CSV quoting enough for formulas?** No. Neutralize dangerous text prefixes before quoting/escaping fields.

68. **How should a keyboard user leave a confirmation dialog?** Provide a reachable cancel action, Escape support and restored focus to the trigger.

## Evidence and delivery

69. **What does await do while PostgreSQL responds?** It suspends that async function. Other requests can progress through the event loop.

70. **Why test concurrent requests on PostgreSQL?** Mock or alternative engines cannot prove the behavior of PostgreSQL row locks and constraints.

71. **What is Supertest for?** Send HTTP requests through the Express middleware, route and response path in tests.

72. **What should Testing Library assert after invalid submit?** A visible accessible field error, preserved inputs and no successful mutation.

73. **Why use one public origin for SPA and API?** Routing /api through the same ingress simplifies cookie handling and browser origin policy.

74. **When should a release apply migrations?** Run reviewed migrations once in a release step with backups and compatibility checked before serving new traffic.

75. **Which results can you defend?** Phase 10 rerun: 120 backend and 38 frontend tests passed. Backend line coverage was 91.44% and frontend line coverage was 69.20%. See [hosted verification](https://github.com/Dakshexe/stockflow-inventory-management/actions/workflows/ci.yml) for the current run.

## Project overview

76. **Who needs a ledger?** A stockroom manager investigating why a balance changed.

77. **What is one location here?** Every product has a single current quantity.

78. **Which requirement is nonfunctional?** Preserving consistency under overlapping requests.

## JavaScript

79. **What does const protect?** The binding remains fixed while an object can still mutate.

80. **Why freeze an intent?** A later edit must never change the original retry payload.

81. **What does finally release?** StockForm resets its sending guard on every completion.

## React

82. **Why does a ref guard clicks?** Its value changes synchronously before React renders.

83. **Why key the stock form?** Switching products must initialize separate form state.

84. **What happens on a render exception?** RenderBoundary offers a route back to overview.

## Node.js

85. **Why run Node 24?** The workspace engine range and generated Prisma client require a compatible runtime.

86. **Where does local configuration load?** environment.js reads the root file outside production.

87. **Why drain connections?** Active HTTP operations need time to complete before disconnecting Prisma.

## Express

88. **Where does req.user originate?** authenticate selects public database fields.

89. **What rejects unsupported media?** app.js checks nonempty write requests before JSON parsing.

90. **What does a 503 probe mean?** The SQL readiness query failed.

## REST APIs

91. **Why return 204 on archive?** Success requires no response entity.

92. **What happens on a missing movement?** The controller emits a 404 domain error.

93. **What distinguishes a replay response?** Stock returns 200 for replay and 201 for creation.

## PostgreSQL

94. **What is MVCC used for?** Related reads share a consistent committed snapshot.

95. **What does a foreign key restrict?** A referenced parent cannot disappear while history depends on it.

96. **Why use timestamptz?** An instant can be grouped consistently in UTC.

## Prisma

97. **Why generate before startup?** The client API derives from the schema.

98. **How is a per-row threshold expressed?** Product.fields.reorderLevel supplies a column reference.

99. **Why use a tagged SQL template?** Values become parameters while the SQL structure stays controlled.

## Authentication

100. **What prevents bcrypt truncation?** Both layers enforce 72 UTF-8 bytes.

101. **What happens without Web Locks?** Automatic rotation fails closed and interactive login is required.

102. **Why keep a family expiry fixed?** Refreshing cannot extend a stolen session indefinitely.

## Authorization

103. **Who can export reports?** Every authenticated role can read the shared inventory.

104. **What stops self-lockout?** updateAccount rejects changes to the acting administrator.

105. **Can revocation cancel a committed write?** No. Subsequent requests see revocation and authorized in-flight work can finish.

## CRUD

106. **Why start at zero?** The first receipt needs its own actor and reason.

107. **What happens on repeated archive?** The existing archived row returns success without a second change.

108. **How is parent assignment ordered?** Shared parent locks coordinate with exclusive archive locks.

## Inventory transactions

109. **What is an issue delta?** The negative of the requested positive units.

110. **Can a count be unchanged?** The API rejects a zero difference.

111. **What if a receipt exceeds the integer range?** The service rejects the resulting overflow before writing.

## Concurrency

112. **Can a count miss intervening changes?** Equal receipts and issues can restore the expected balance.

113. **How is overlap observed?** A separate connection checks PostgreSQL blocking chains before releasing the gate.

114. **What if the waiting administrator was demoted?** The locked actor recheck denies the request.

## Idempotency

115. **What identifies an intent?** The actor and request UUID derive a stable movement identifier.

116. **What if only the reason changes?** The original key conflicts with the new payload.

117. **What survives a browser reload?** The committed ledger survives but uncertain client intent is lost.

## Dashboard analytics

118. **How are quiet days displayed?** A generated calendar joins to daily aggregates and fills zeros.

119. **What happens to archived history?** Historical movement aggregation keeps it.

120. **Does a gain count as a receipt?** Positive adjustments have their own series.

## CSV reports

121. **What happens at 5001 matching rows?** Export returns EXPORT_LIMIT before fetching them.

122. **Why preserve a negative delta?** It is a trusted numeric field used for arithmetic.

123. **When is the object URL released?** The download helper schedules revocation after triggering the anchor.

## Security

124. **Why disable response caching?** Shared browsers should avoid retaining protected response bodies.

125. **Whose IP can the limiter see?** With proxy trust off it sees the socket peer.

126. **What changed after npm audit?** A scoped Effect override addressed a Prisma configuration dependency advisory.

## Testing

127. **Why compare session IDs around seed?** Existing browser sessions are valid preconditions.

128. **Why force audit insertion failure?** It demonstrates rollback of previously attempted writes.

129. **What does axe leave uncertain?** Human usability and assistive technology behavior still require review.

## Performance

130. **Why skip a new index?** Small measured scans did not justify write overhead.

131. **What does p95 mean in this benchmark?** The nineteenth ordered sample of twenty.

132. **Why limit pool size?** Unbounded clients would exhaust database connections under load.

## Docker

133. **Where does bcrypt come from?** Linux npm ci supplies the native dependency inside the image.

134. **What is published on the host?** Only loopback HTTPS for the rehearsal stack.

135. **Why keep the CLI in a migration stage?** Schema deployment can run independently from normal API startup.

## Deployment

136. **Why can a deep link reload?** Nginx falls back to index.html outside the API location.

137. **What did the database outage demonstrate?** Liveness stayed available while readiness returned 503.

138. **What validates a restored copy?** Seven table hashes and an independent ledger query.

## CI/CD

139. **Which branches run push checks?** The workflow filters pushes to main.

140. **What does npm caching save?** Downloaded packages can be reused while npm ci reconstructs dependencies.

141. **Did hosted verification succeed?** Check the conclusion for the exact commit in [GitHub Actions](https://github.com/Dakshexe/stockflow-inventory-management/actions/workflows/ci.yml).

## System design

142. **How would multiple warehouses change the schema?** Introduce location-specific balances and movement references.

143. **What would a cursor contain?** The selected ordered value and unique id tie-breaker.

144. **How would you support a large export?** Use a bounded background snapshot job with authorized retrieval and expiry.

## Troubleshooting

145. **Why can a development login fail over HTTPS?** The release volume contains separate accounts.

146. **Why might npm ci fail on Windows?** A running API can hold bcrypt.node open.

147. **What should follow a missing CSV response?** Inspect authenticated status and EXPORT_LIMIT before retrying.

## Résumé and behavior

148. **How did AI help?** Describe the actual Codex-assisted implementation and the checks you personally reviewed.

149. **Which evidence supports reliability?** Explain a concrete rollback assertion and its limits.

150. **How would you answer a scale question?** State the 36-product local workload and propose a representative larger trial.

## Deep follow-ups

**43 · Last unit.** In backend/src/services/stock.js, changeStock reads the locked row before subtraction. With one available, the first request commits zero and the second reads zero and rejects. **Would an ordinary transaction suffice?** Two unlocked reads could both see one. READ COMMITTED needs the locking read here.

**53 · Lost receipt.** frontend/src/pages/Movements.jsx retains the frozen intent. A committed receipt of four followed by an identical retry returns the original movement. **What if the balance later becomes two?** The replay still describes the original result. Refetch current product state separately.

**24 · Demotion.** backend/src/repositories/administration.js checks the live family under the administration lock. **Why check twice?** An actor can lose permission while waiting after middleware succeeds. The fresh read closes that race.

**62 · Valuation.** backend/src/repositories/analytics.js sums NUMERIC costs times units across active rows. Three at 0.10 contribute exactly 0.30. **Can this recover old valuations?** Historical costs are absent. Movement dates alone cannot reconstruct them.
