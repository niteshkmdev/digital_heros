# Digital Heroes PRD (Level 2)

**A custom web-to-print platform brief for full-stack development trainees.**

| | |
|---|---|
| Document | PRD (Sample) |
| Version | 1.0, March 2026 |
| Purpose | Trainee selection assignment |
| Audience | Full-stack development trainees |
| Website | digitalheroes.co.in |
| Submissions | hr@digitalheroes.co.in |

Source: `Digital_Heroes_PRD_level 2.pdf`. If this file and the PDF disagree, the PDF wins.

> This brief is your single source of truth. Where it is silent, make a reasonable decision, document it, and be ready to defend it. Identifying and resolving ambiguity is part of what we are assessing.

## Contents

1. [Project overview](#1-project-overview)
2. [Core objectives](#2-core-objectives)
3. [User roles](#3-user-roles)
4. [Product catalogue and configuration](#4-product-catalogue-and-configuration)
5. [Pricing and checkout](#5-pricing-and-checkout)
6. [Web-to-print designer](#6-web-to-print-designer)
7. [Print-file and variable-data engine](#7-print-file-and-variable-data-engine)
8. [Proof and version control](#8-proof-and-version-control)
9. [Accounts and reorder](#9-accounts-and-reorder)
10. [Customer dashboard](#10-customer-dashboard)
11. [Production dashboard](#11-production-dashboard)
12. [UI / UX requirements](#12-ui--ux-requirements)
13. [Technical requirements](#13-technical-requirements)
14. [Scalability considerations](#14-scalability-considerations)
15. [Mandatory deliverables](#15-mandatory-deliverables)
16. [Evaluation and testing](#16-evaluation-and-testing)

---

## 1. Project overview

Build a custom web-to-print platform for a multi-division print business. Customers configure, design, proof, and order print products online. Staff run every job from quote to production in one place.

The platform is subscription-free and transactional, for a print house running **six divisions** under one roof: labels & stickers, race & event numbers, MTB boards, stamps, trophies, and laser-cut work. It must feel like a modern, Shopify-grade storefront, but do real production work the moment an order lands. It must not stop at an artwork upload.

Customers will be able to:

- Browse the six product ranges and see live examples of real print work.
- Configure a product (size, material, quantity) and get an **instant price**.
- Design artwork in-browser or upload finished files, then approve a proof.
- Pay, track the order, and **reorder in one click** from saved designs.

Summary: 6 product divisions, 2 user journeys, 1 owned platform.

## 2. Core objectives

| Objective | Requirement |
|---|---|
| Pricing engine | Instant per-unit pricing by product, size and quantity, with automatic volume discounts. |
| Web-to-print designer | In-browser editing constrained to printable zones, with a real-time proof preview. |
| Flexible product logic | Parameter-driven products: dynamic sizing, not one SKU per dimension. |
| Print-file output | Automated high-resolution, production-ready files generated per order. |
| Accounts & reorder | Customer accounts with order history, saved designs and one-click reorder. |
| Production dashboard | An internal console to run every job through a clear pipeline. |
| Outstanding UI/UX | A confident, modern interface that does not look like a generic print store. |

## 3. User roles

Three roles share one backend. Define permissions clearly: what each role can see and do is part of the assessment.

| Public visitor | Registered customer | Administrator |
|---|---|---|
| View the platform and product ranges | Manage profile and settings | Manage users and orders |
| Browse the live work gallery | Configure, design and order products | Run the production pipeline |
| Use the instant price calculator | Approve proofs / request changes | Download print-ready files |
| Initiate signup / first order | View order history and reorder | Manage products and templates |
| | Save and reuse past designs | Access reports and analytics |

## 4. Product catalogue and configuration

A small, clean front-end catalogue powered by flexible logic, so the range can grow without flooding the admin with near-duplicate SKUs.

**The six divisions**

1. Labels & stickers
2. Race & event numbers
3. MTB boards
4. Stamps
5. Trophies
6. Laser-cut work

**Configuration rules**

- **Parameter-driven products.** A single product models many variants. Do not create one SKU per size.
- **Dynamic sizing.** Size, material, orientation and quantity are configured, not pre-listed.
- **Per-placeholder fitting rules.** Shrink-to-fit, tracking, and min/max font size so content always fits the print area.

Why it matters: one flexible product replaces dozens of near-duplicate SKUs, cutting catalogue bloat and admin overhead.

## 5. Pricing and checkout

Transactional, not subscription. The platform earns per order, priced live by an instant calculator. No quote forms, no waiting.

| Area | Requirement |
|---|---|
| Pricing engine | Live per-unit pricing by product, size and quantity. Price updates instantly as options change. |
| Volume discounts | Applied automatically from a defined quantity floor (e.g. from 100 units). |
| Tax | VAT-inclusive totals shown at a glance; final price confirmed at checkout with no surprises. |
| Gateway | Stripe or an equivalent PCI-compliant provider via an integrated checkout. |
| Order capture | Payment and full order data written to the structured backend against the customer account. |
| Accounting-ready | Order records structured for clean export to accounting (Xero-ready data shape). |

**No subscription tax.** Revenue is per order. Do not build a recurring-billing model. Build a clean, fast, per-order checkout instead.

## 6. Web-to-print designer

The designer lets customers build artwork in-browser, but only inside producible zones, so nothing unprintable reaches the production floor.

- **Template-driven editing.** Add and edit text, choose fonts and sizes, set colours, upload logos, and reposition, resize or rotate elements.
- **Print-area constraints.** Editing is locked to defined print areas; unprintable artwork cannot be created.
- **Real-time proof preview.** Artwork is shown in position: what is approved matches what is printed.
- **Upload path.** Customers may upload finished artwork instead (PDF, SVG, AI, PNG).
- **Saved designs.** Approved artwork is stored against the account for fast repeat ordering.

## 7. Print-file and variable-data engine

This is the part that separates a real web-to-print platform from a generic store: turning an approved design into a file a printer can actually run.

**Production output**

- **Automated print-ready files.** Per-order high-resolution PDF and PNG, with defined bleed and resolution per product type.
- **CSV variable-data merge.** Server-side processing generates one artwork file per row for race numbers and bulk jobs, with no manual tweaking.
- **Per-placeholder fitting.** Shrink-to-fit, horizontal tracking and min/max font size so variable content always fits.

**Structure by default**

Outputs follow a predictable naming convention and are grouped in order-based directories:

```
OrderID_ProductType_Date_Output
```

**Server-side where it counts.** Print-file generation and CSV merge must run on the server, keeping heavy processing off the customer's device and consistent across every order.

## 8. Proof and version control

Every proof revision is logged, so there is never a question of which file the customer actually approved.

- **Versioned proofs.** Each revision is stored as v1, v2, ... against the order.
- **Approval logs.** Record who approved which version and when.
- **Change requests.** Customers can request revisions before approving the final proof.
- **Approval gate.** Print-ready files unlock only once a proof is approved.

## 9. Accounts and reorder

Customer accounts that remember everything turn a repeat job into a single click and keep proofs retrievable against the account.

- **Authentication.** Secure login and registration.
- **Order history.** Every past order, its status and its files, accessible to the customer.
- **Saved proofs and designs.** Approved artwork stored for reuse.
- **One-click reorder.** Re-place a previous order from saved artwork without redesigning.

## 10. Customer dashboard

The signed-in customer dashboard must include all of the following modules.

- [ ] Account and profile status
- [ ] Order history with current status
- [ ] Score / configuration of saved designs
- [ ] Active proofs and their version state
- [ ] One-click reorder of past jobs
- [ ] Downloadable invoices / receipts

> **Note:** the customer never sees production files or other customers' data. Keep the customer view and the admin view strictly separated by role.

## 11. Production dashboard

The internal console is a single source of truth. Every order arrives with its artwork and configuration attached, and moves through a clear pipeline.

**Pipeline**

```
Quote → Order → Artwork → Proof → Production → Completed
```

**Required capabilities**

1. **Searchable job database.** Filter by status, customer, date and product type.
2. **Ready-for-production indicators.** Every order shows whether files are unlocked.
3. **Download production files.** Pull high-resolution PDFs and per-row CSV artwork from the order record.
4. **Advance the pipeline.** Move jobs through each stage with status updates.
5. **Reports and analytics.** Totals for orders, revenue and product-family throughput.
6. **Archive.** Completed work is retained for fast retrieval on repeat and event orders.

## 12. UI / UX requirements

**Boutique industrial.** Clean, technical and fast, warm enough for makers and small businesses. It must not look like a generic, templated print store.

- **Feel:** a confident accent colour driving every call to action, on a neutral base. Geometric headings, and a body face built for dense specs on a phone.
- **Required surfaces:** a product hub of equal-weight tiles as navigation, a live instant-price calculator, and a gallery of real work organised by product family.
- **Direction in one line:** mobile-first, motion-enhanced, fast. Subtle transitions and microinteractions: capable and modern without shouting over the products.

## 13. Technical requirements

A modern, transferable stack with nothing exotic. Heavy work runs server-side. The reference stack is recommended; equivalents are acceptable if justified.

| Layer | Recommended |
|---|---|
| Frontend | Next.js, React, Tailwind |
| Backend | Node.js, Supabase, server APIs |
| Storage and integrations | Cloud storage, payment gateway, Xero-ready |

**Non-negotiable**

- **Mobile-first, fully responsive** across mobile and desktop.
- **Fast performance:** optimised assets, minimal blocking resources.
- **Secure authentication:** JWT or session-based, HTTPS enforced.
- **Email notifications:** order updates, proof status, completion alerts.
- **Server-side file generation** for print files and CSV merge.

## 14. Scalability considerations

- Architecture must support adding new product divisions and template groups without rework.
- Data structures extensible toward corporate / multi-account ordering.
- Codebase structured to support a future mobile-app version.
- An accounting-integration path (full Xero API) ready to switch on later.

## 15. Mandatory deliverables

| Deliverable | What it must include |
|---|---|
| Live website | A fully deployed, publicly accessible URL. |
| Customer panel | Test credentials; signup / login / configure / design / proof / dashboard all functional. |
| Admin panel | Admin credentials; user management, production pipeline, file download, reports. |
| Database | Backend connected (e.g. Supabase) with a proper, documented schema. |
| Source code | Clean, structured, well-commented codebase. |

**Deployment constraints**

- Deploy to a **new** Vercel account, not a personal or existing one.
- Use a **new** Supabase project, not a personal or existing one.
- Environment variables must be properly configured and never committed.

## 16. Evaluation and testing

**Scoring criteria**

| Criterion | What is judged |
|---|---|
| Requirements interpretation | How accurately requirements are translated into working features. |
| System design | Quality of architecture decisions and data modelling. |
| UI/UX creativity | Originality, polish and engagement of the interface. |
| Data handling | Accuracy of pricing, file output and order logic. |
| Scalability thinking | Extensibility of the codebase and data structures. |
| Problem-solving | How ambiguous requirements are identified and resolved. |

**Testing checklist**

- [ ] Signup and login
- [ ] Product configuration and live pricing
- [ ] Volume-discount calculation
- [ ] Designer: print-area constraints
- [ ] Proof versioning and approval gate
- [ ] Print-file and CSV merge output
- [ ] Reorder flow
- [ ] Admin pipeline and file download
- [ ] Responsive on mobile and desktop
- [ ] Error handling and edge cases
