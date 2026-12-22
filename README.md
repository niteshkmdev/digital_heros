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

## Designer limits

The online designer draws text as outlines from eight bundled fonts, so what the customer sees is what prints. This has consequences:

- **Scripts:** Latin and Latin-extended letters only (English, most European languages, Turkish, Polish and similar). Hindi and other complex scripts are not supported; the designer warns when a letter has no shape in the chosen font. Customers can upload finished artwork instead.
- **Ligatures:** none. Letters are placed one by one with kerning, so fonts with decorative ligatures (such as Pacifico) look slightly looser than in a word processor.
- **Line breaks:** only where the customer presses Enter. There is no automatic word wrap; text shrinks to fit its box, then tightens spacing, and is flagged if it still does not fit.
- **Files:** PDF and AI uploads are printed as supplied and are not previewed in the browser; staff make a proof.
- **Accounts:** visitors can design and keep a draft in the browser; adding a logo, uploading files and saving need an account.
- **Fonts:** files live in `public/fonts/` (made by `npm run fonts:sync`), licences in `public/fonts/licenses/`.

## Print files

Staff make print files from a saved design at `/api/v1/admin/outputs`: a vector PDF and a PNG at the product's dpi, both with bleed. A CSV list makes one file set per row, worked off 25 rows at a time (call `process` until nothing is pending). Rows whose text does not fit, or that need letters the font lacks, are still made and flagged. Files are named `Ref_ProductType_Date_Output` and downloaded one by one or as a ZIP.

## Payments

Checkout uses Razorpay. With the three `RAZORPAY_*` variables blank, a local stand-in gateway with the same signature rules runs the whole purchase on a development machine (a "Test payment" window replaces Razorpay's). It refuses to run in production. For real test payments set the keys and register the webhook `POST /api/v1/webhooks/razorpay` for `payment.captured`, `order.paid` and `payment.failed`.

## Cache note

Catalogue pages are cached. After `npm run db:seed` restart `npm run dev`, because seeding writes to the database directly and cannot clear a running server's cache.
