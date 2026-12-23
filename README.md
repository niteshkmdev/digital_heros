# PressHouse

Web-to-print platform (Digital Heroes Level 2 assignment). Requirements are in `PRD.md`; project rules for contributors are in `AGENTS.md`.

## Run it locally

```
npm install
npm run db:up        # PostgreSQL in Docker
npm run s3:setup     # local S3 (RustFS): bucket and CORS rules
npm run db:migrate
npm run db:seed
npm run dev
```

Other commands: `npm test` (unit), `npm run test:int` (needs the dev server running), `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build`.

For sample jobs in every stage, start `npm run dev` and run `npm run db:seed:demo` in another terminal. It signs in as the seed customer and admin and places orders through the API. It only runs against a local server, and does nothing if that customer already has orders. `npm run test:int` deletes those orders.

## Designer limits

The online designer draws text as outlines from eight bundled fonts, so what the customer sees is what prints. This has consequences:

- **Scripts:** Latin and Latin-extended letters only (English, most European languages, Turkish, Polish and similar). Hindi and other complex scripts are not supported; the designer warns when a letter has no shape in the chosen font. Customers can upload finished artwork instead.
- **Ligatures:** none. Letters are placed one by one with kerning, so fonts with decorative ligatures (such as Pacifico) look slightly looser than in a word processor.
- **Line breaks:** only where the customer presses Enter. There is no automatic word wrap; text shrinks to fit its box, then tightens spacing, and is flagged if it still does not fit.
- **Files:** PDF and AI uploads are printed as supplied and are not previewed in the browser; staff make a proof.
- **Accounts:** visitors can design and keep a draft in the browser; adding a logo, uploading files and saving need an account.
- **Fonts:** files live in `public/fonts/` (made by `npm run fonts:sync`), licences in `public/fonts/licenses/`.

## Print files

Staff make print files from a paid job whose proof the customer approved, at `/api/v1/admin/outputs` (body `{ itemId }`): a vector PDF and a PNG at the product's dpi, both with bleed. A CSV list makes one file set per row, worked off 25 rows at a time (call `process` until nothing is pending). Rows whose text does not fit, or that need letters the font lacks, are still made and flagged. Files are named `Ref_ProductType_Date_Output` and downloaded one by one or as a ZIP.

## Jobs and proofs

Every paid item is a job that moves Order, Artwork, Proof, Production, Completed. A paid online design gets an automatic proof sheet (CSV jobs show up to six sample rows); supplied artwork waits for a staff proof. The customer approves or asks for changes at `/proofs/{jobNumber}`; approval unlocks production files. Staff drive jobs through `/api/v1/admin/jobs`; moves outside the normal path need a reason and are logged.

## Customer area

`/account` has tabs for the overview (status, proofs waiting, latest jobs), orders, saved designs, invoices and profile. Reorder on a job puts it back in the cart as a new job priced today, using the artwork frozen when it was paid, so it works even after the saved design is deleted. Saved name, address and GSTIN prefill checkout.

## Admin console

`/admin` is a sidebar console for staff. The dashboard shows jobs by stage, jobs on hold, jobs waiting on staff and approved jobs ready to print. Jobs has a table and a drag-and-drop board with filters; a forced move, hold or cancel asks for a reason. The job page handles proofs and print files. Users, settings (divisions, lists, tax classes, business details), reports (with a Xero CSV) and a staff profile are included. Products and templates have full tabbed editors with a live price tester and a live preview drawn by the same renderer as the designer and the print engine. There is no Roles page: roles are Admin and Customer.

## Email notifications

Customers get emails for a confirmed order, a proof ready to check, a job in production, a completed job, and a job put on hold or cancelled (with the staff reason). Staff get mail at the support email in Settings when an order is paid, a proof is approved, or a customer asks for changes. Mail is sent after the change is saved and never blocks it; every email is recorded in `email_log`, shown on the job page, and a failed one can be sent again. Locally mail goes to Mailpit at http://localhost:8025.

## Public site

`/` is the storefront: a hero with a quick quote, equal-weight product tiles, how an order runs, sample work and the CSV band. `/products` and `/products/{slug}` price live in the browser with the same `priceQuote()` the server uses, show how the price is made and a unit-price ladder, and open the designer or the upload page with the same choices (they travel in the link: `size`, `preset`, `qty`, `o.<option>`). `/calculator` prices any product, `/gallery` shows sample work by product family, `/upload` takes finished artwork into the cart, and `/how-it-works` explains the proof promise. The seed loads 20 products across the six divisions and 28 templates. Each template has its own artwork (drawn in `src/server/db/seed/art.ts`, uploaded to storage by `npm run db:seed`), and tiles and the gallery show it on the product. The pictures and the logo examples are original illustrations, not photographs.

## Payments

Checkout uses Razorpay. With the three `RAZORPAY_*` variables blank, a local stand-in gateway with the same signature rules runs the whole purchase on a development machine (a "Test payment" window replaces Razorpay's). It refuses to run in production. For real test payments set the keys and register the webhook `POST /api/v1/webhooks/razorpay` for `payment.captured`, `order.paid` and `payment.failed`.

## Security and SEO

- Changing requests are rate limited per user or IP in production (table `api_limit`). Run migrations before deploying.
- A Content Security Policy is built from the S3 settings at build time, so changing the bucket needs a new build.
- `GET /api/v1/cron/cleanup` (bearer `CRON_SECRET`) removes stale uploads and old print files; `vercel.json` runs it daily.
- `NEXT_PUBLIC_APP_URL` must be the public domain: canonical links, `/sitemap.xml`, `/robots.txt` and share images use it.
- Icons and the default share image come from `scripts/brand-assets.ts`.

## Cache note

Catalogue pages are cached. After `npm run db:seed` restart `npm run dev`, because seeding writes to the database directly and cannot clear a running server's cache.
