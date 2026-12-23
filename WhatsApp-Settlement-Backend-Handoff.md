# POS settlement and WhatsApp receipt PDF

**Audience** POS API, deployment and frontend teams  
**Status** Proposed integration based on WhatsApp-Frontend.md, WhatsApp-Deployment.md and the current React client. Backend implementation and deployed configuration have not been verified.

## Decision requested

Keep payment settlement independent of WhatsApp. The cashier enters the customer's name and mobile number and confirms consent for this bill. After settlement succeeds, the client uploads the same 80 mm receipt content used for the physical bill. The backend queues the PDF and sends it through TryOWBot. A printer connection is unnecessary for PDF generation.

The five documented WhatsApp routes already cover the messaging workflow. No new messaging endpoint or change to payment amounts is proposed. Please confirm the following POS contracts before rollout. Extend existing responses only where the information is missing.

## POS API confirmations and conditional changes

| Priority | Contract | Request for the backend team |
|---|---|---|
| Required | POST /api/POS/SettleBill | Supply sanitized success, business failure and duplicate settlement examples, including HTTP status and body. Confirm the exact success predicate and when the committed bill is visible to SendBill. Preserve the existing data value 1 as a success flag. |
| Required | Fast-food createOrder response | Confirm the existing field for KSMId alongside fnBillResponse.billNo. If absent, add fnBillResponse.ksmId as a positive integer and return the authoritative bill date and time. The current client uses billNo for both IDs. It must use the real KSMId for settlement and upload. |
| Required | Unsettled bills and reprint report | Confirm KSMId, KSMBillNo, branch, outlet and original bill date for each bill. Include ksmId in GetFilteredBillDetails if absent. A settlement row ID, KOT ID or list index cannot substitute for KSMId. |
| Required for previously issued bills | GET /api/POS/GetReprintBill | Confirm a read-only lookup by branch, outlet and KSMId. If unsupported, add an optional billId to the existing route or provide an equivalent read-only lookup. Keep older callers working. Validate the supplied bill number against the ID. Avoid ambiguous matches on reused bill numbers. |
| Required for receipt parity | Final bill data | Confirm the authoritative print snapshot is available before the client clears the order or can be fetched by ID after settlement. Return original business date, billTime, bill identity, outlet, table, subtable, waiter, pax, KOT references where printed, items, tax mode, group taxes, discounts and units, service charges, rounding, final amount, and any original guest GST and company fields printed. Document which fields are supplied separately. |
| Required for eligibility | WhatsApp queue validation | Confirm AccountType F, settled and uncancelled status, authorized branch and assigned outlet. State whether room transfer, company credit, NC and individually settled split bills qualify. Confirm the behavior when an original bill is modified, split or cancelled after queueing. |

### Suggested additive response fields if missing

Example for the order creation response. Values are illustrative. Preserve existing fields and types.

```json
{
  "fnBillResponse": {
    "ksmId": 125,
    "billNo": 12345,
    "billDate": "2026-12-16",
    "billTime": "2026-12-22T12:15:00"
  }
}
```

The business date and clock time may differ. Confirm their meaning. The client will use the original bill date and the time component of billTime without substituting the current time.

For historical lookup, return the bill identity alongside the existing cart.food, tax.grandTotal, tax.taxList and billTime fields. Prefer an explicit error for missing or ambiguous records. In an earlier test, the report showed bill 90 for 16 December 2026 at ₹37, while GetReprintBill returned an empty cart, outlet 0 and total 0. Please check the lookup against a comparable staging record with and without billDate. A later supplied example had populated items. The cause of the earlier empty response remains unconfirmed.

## Existing WhatsApp contract to verify in staging

Use the current client API base URL and POS bearer token on all five routes. Provider credentials stay server-side.

| Route | Expected behavior |
|---|---|
| GET /api/WhatsApp/GetSettings?branchCode=BR001 | Return isActive, autoSendBill, displayName and maxPdfBytes. Disabled or unavailable settings must leave settlement usable. |
| POST /api/WhatsApp/SendBill | Accept multipart form data. Return HTTP 202 with queueId, requestId, originalId, bill identity and status. Repeating an identical request must return its current state without a duplicate send. |
| GET /api/WhatsApp/GetStatus?queueId=101 | Return the authorized queue record and safe error details. |
| GET /api/WhatsApp/GetHistory | Support branchCode, inclusive UTC fromDate and toDate, maximum 366 days, skip in steps of 50. Match branch, outlet, bill ID and number. |
| POST /api/WhatsApp/ResendBill | Accept original queueId and a fresh requestId on explicit confirmation. Retain the original PDF and recipient. Enforce eligibility, retention, pending or uncertain resend checks and the one-minute interval. |

### SendBill multipart fields

| Field | Value |
|---|---|
| RequestId | New UUID per original submission. Reuse for identical network retries. |
| BranchCode | Authenticated branch, maximum 50 characters |
| OutletCode | Assigned positive integer |
| BillId | Actual positive KSMId |
| BillNo | Positive KSMBillNo |
| MobileNumber | String of 8–15 digits including country code, no plus sign, spaces or leading zero |
| CustomerName | Optional, maximum 150 characters, defaults to Guest |
| BillPdf | application/pdf file, limited to the smaller of configured maxPdfBytes and 5 MiB |

CustomerName and MobileNumber are messaging fields. No added settlement columns or changes to room guest identity are needed for this scope. Confirm separately if business requirements include permanent customer records or printing contact information.

## Recovery and operational requirements

- Retry an interrupted upload with the identical UUID, recipient, bill identity and PDF bytes under the same operator, client, branch and outlet. Never repeat settlement for a messaging failure.
- HTTP 202 records a submission. PENDING, PROCESSING and SENDING are in progress. RETRY belongs to the worker. ACCEPTED means provider acceptance only. FAILED requires review. UNKNOWN requires provider reconciliation before further action.
- Check history before recovering a missed upload from Reprint. Only retained ACCEPTED or FAILED originals qualify for explicit resend. A changed recipient is unsupported.
- Confirm POS schema and configuration scripts, branch activation, global enablement, worker availability, JWT outlet assignment and SQL permissions. The integration ships disabled.
- Confirm the approved PDF header template and six parameters in order — customer name, branch display name, bill number, two-decimal amount, bill date and contact number. Supply redacted provider success and failure examples and confirm response mapping.
- Confirm either externally reachable HTTPS document links with 24-hour expiry or a tested external upload adapter with expiry and deletion. Keep keys, document links, mobile numbers and PDFs out of diagnostic logs. Confirm terminal PDF cleanup and a separate retention policy for personal data.

## Joint acceptance tests

1. Use a staging bill whose KSMId differs from its number. Verify normal table, keyboard, fast-food and outstanding bill settlement independently.
2. Compare an actual print with the received PDF for each print format. Check long names, multiple groups, GST, discounts, charges, round-off, timestamps and long receipts. Confirm no KOT is attached.
3. Verify disabled settings, declined consent and failed settlement create no upload. Invalid recipient details must allow the cashier to opt out and proceed.
4. Simulate a successful payment followed by a settlement failure. Confirm no WhatsApp submission occurs. Reconcile payment independently.
5. Simulate a lost upload response and repeat the same request. Confirm one queue record and one provider submission. Verify retry, UNKNOWN, manual resend and expired PDF behavior.
6. Check unauthorized outlets, wrong bill identity, cancelled and unsettled bills, oversized files and wrong media types. Verify a messaging error never changes a successful settlement.

**Requested reply** Return sanitized sample responses for the four settlement paths, the exact KSMId field, settlement success rules, final receipt lookup contract, eligible modes and staging readiness. No production secrets or customer data are needed.
