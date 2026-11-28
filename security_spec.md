# Security Specification — Hura Hura Laundry

## 1. Data Invariants (Phase 0)

1. **Identity Integrity (`users/{userId}`)**:
   - A newly registered user (`pembeli` or `supplier`) can only create their own document (`/users/{uid}`) with `uid == request.auth.uid`, `email_verified == true`, and `role in ['pembeli', 'supplier']`.
   - Self-escalation to `admin` or `owner` on create or update is strictly denied.
   - Regular users cannot modify `role`, `active`, `uid`, or `createdAt`.
   - User PII (`email`, `phone`, `address`) is readable (`get`) only by the document owner (`uid == userId`) or verified Admin/Owner.

2. **Server-Side RBAC (`admins/{adminId}`)**:
   - Admin/Owner permissions are derived exclusively from `admins/{request.auth.uid}` or the bootstrapped verified Owner email `farhanmaulanarasyid20@gmail.com` with `request.auth.token.email_verified == true`.
   - Non-owner users can never create, modify, or delete documents in `/admins/{adminId}`.

3. **Order Integrity (`orders/{orderId}`)**:
   - Customer order creation enforces `customerId == request.auth.uid`, initial `status == 'Diterima'`, initial `paymentStatus == 'Belum Bayar'`, `quantity > 0`, `totalPrice >= 0`, and verified existence of `services/{serviceId}`.
   - Customers can only update `paymentMethod`, `paymentStatus` (`Belum Bayar -> Lunas`), and `paidAt` on their own unpaid orders. They cannot forge order status (`Selesai`), unit price, or another customer's order.
   - Only Admin/Owner can advance `status` or modify pricing/quality flags (`isRework`, `hasComplaint`).

4. **Shipment Workflow & Terminal State Locking (`shipments/{shipmentId}`)**:
   - Suppliers can create shipments only with `supplierId == request.auth.uid` and `status == 'Menunggu'`.
   - Once a shipment reaches a terminal state (`Disetujui` or `Ditolak`), updates are blocked unless performed by a verified Owner/Admin override.

5. **Confidential Operational & HR Collections (`employees`, `configs`, `weeklyHistory`)**:
   - Accessible exclusively to verified Admin/Owner accounts. Customers and Suppliers receive `PERMISSION_DENIED` on all read and write operations.

6. **Path & Payload Hardening**:
   - Every single-document rule validates `isValidId(docId)` (`^[a-zA-Z0-9_-]+$`, max 128 chars).
   - Every string enforces bounded `.size()`, and every create/update checks strict key allowlists (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

---

## 2. The "Dirty Dozen" Adversarial Payloads (Expect `PERMISSION_DENIED`)

1. **Unverified Email Spoofing Admin**:
   - Auth: `{ uid: "attacker-1", email: "farhanmaulanarasyid20@gmail.com", email_verified: false }`
   - Op: `UPDATE /services/svc-kiloan-reg` with `{ price: 1 }`
   - Expected: `PERMISSION_DENIED`

2. **Self-Assigned Owner Privilege Escalation on Signup**:
   - Auth: `{ uid: "user-evil", email: "evil@gmail.com", email_verified: true }`
   - Op: `CREATE /users/user-evil` with `{ uid: "user-evil", role: "owner", name: "Evil", username: "evil", phone: "081", email: "evil@gmail.com", active: true, createdAt: "..." }`
   - Expected: `PERMISSION_DENIED`

3. **Role Promotion via Profile Update**:
   - Auth: `{ uid: "user-p1", email: "p1@gmail.com", email_verified: true }`
   - Op: `UPDATE /users/user-p1` changing `role` from `"pembeli"` to `"admin"`
   - Expected: `PERMISSION_DENIED`

4. **Shadow / Ghost Field Injection on Order Create**:
   - Auth: `{ uid: "user-p1", email: "p1@gmail.com", email_verified: true }`
   - Op: `CREATE /orders/ord-ghost` including extra field `adminOverride: true`
   - Expected: `PERMISSION_DENIED`

5. **Customer Order State Shortcutting (`Diterima -> Selesai`)**:
   - Auth: `{ uid: "user-p1", email: "p1@gmail.com", email_verified: true }`
   - Op: `CREATE /orders/ord-skip` with `status: "Selesai"` or `paymentStatus: "Lunas"`
   - Expected: `PERMISSION_DENIED`

6. **Cross-User PII Read on `/users/{otherUid}`**:
   - Auth: `{ uid: "user-p1", email: "p1@gmail.com", email_verified: true }`
   - Op: `GET /users/user-p2`
   - Expected: `PERMISSION_DENIED`

7. **Blanket Order List Scraping Without Customer Filter**:
   - Auth: `{ uid: "user-p1", email: "p1@gmail.com", email_verified: true }`
   - Op: `LIST /orders` (unfiltered query returning another user's order)
   - Expected: `PERMISSION_DENIED`

8. **Path Poisoning (1.5KB Junk Document ID)**:
   - Auth: `{ uid: "user-p1", email: "p1@gmail.com", email_verified: true }`
   - Op: `CREATE /orders/${"a".repeat(1500)}`
   - Expected: `PERMISSION_DENIED`

9. **Supplier Spoofing Another Supplier's Shipment**:
   - Auth: `{ uid: "sup-1", email: "sup1@gmail.com", email_verified: true }`
   - Op: `CREATE /shipments/shp-spoof` with `supplierId: "sup-2"` and `status: "Disetujui"`
   - Expected: `PERMISSION_DENIED`

10. **Terminal State Tampering on Approved Shipment**:
    - Auth: `{ uid: "sup-1", email: "sup1@gmail.com", email_verified: true }`
    - Op: `UPDATE /shipments/shp-approved` changing `quantity: 9999`
    - Expected: `PERMISSION_DENIED`

11. **Customer Reading Employee Salaries (`/employees`)**:
    - Auth: `{ uid: "user-p1", email: "p1@gmail.com", email_verified: true }`
    - Op: `LIST /employees`
    - Expected: `PERMISSION_DENIED`

12. **Customer Modifying Operational Costs (`/configs/costs`)**:
    - Auth: `{ uid: "user-p1", email: "p1@gmail.com", email_verified: true }`
    - Op: `UPDATE /configs/costs` with `{ updatedAt: "..." }`
    - Expected: `PERMISSION_DENIED`
