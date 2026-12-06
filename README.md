# ZedTwo — Email Signatures Studio

A full-stack, self-hosted & edge-deployable email signature management suite (**ZedTwo Signatures**, **Admin Panel**, **Mail Client Add-in**, **Attributes Manager**, **My User Info**, **ZedTwo Insights**, and **Mail & Delivery Hub**), built with React, TypeScript, Tailwind CSS, Express / Cloudflare Workers, and SQLite / Cloudflare D1.

## Quick Start (Local)

```bash
npm install
npm run build
npm start
```

Then open **http://localhost:3488** (or run `npm run dev` for hot-reload development on `http://localhost:5173`).

## Deploy to Cloudflare (Workers + D1 + Assets)

```bash
npm run build
npx wrangler d1 migrations apply zedtwo-signatures-db --remote
npm run cf:deploy
```

## Included Apps (9-Dot App Launcher)

1. **Signatures (`Signatures`, `Access rights`, & `Templates`)**
   - Manage **Cloud (server-side)**, **Client (add-in)**, and **Autoresponder** rules with drag-and-drop priority ordering, contextual bulk actions (`Edit`, `Delete`, `Publish/Unpublish`, `Export`, `Clone`, `Convert`, `Move up/down`), density views, and JSON import/export.
   - Multi-tab **Rule Wizard** (`Name`, `Senders`/`Reply from`, `Recipients`/`Reply to`, `Keywords` with `*` wildcards & removal, `Scheduler`, `Limiter`, `Logic`, `Design`).
   - **Test Rules Simulator**: Evaluate matching rules, suppression keywords, reply placement, and rendered HTML/plain-text emails without sending.
   - **WYSIWYG Ribbon Signature Editor**: `Main`, `Email layout`, `Formatting`, `Table layout`, and `Placeholder` tabs; **Template Library** with **Quick Customization** toggles; HTML Source Editor; Email Preview modal; Embedded (CID) or Online pictures; UTM/click-tracked links; Social & Meeting links; One-Click CSAT Surveys; `{RT}...{/RT}` blank-removal tags; Conditional Placeholders Manager; and QR Code vCard generation.
2. **Mail & Delivery Hub (Ready to Use Immediately)**
   - **1-Click Copy Rich Signature** (`text/html` + `text/plain`) for instant pasting into any desktop or webmail client.
   - Download `.html` or RFC822 `.eml` (with inline CID image attachments).
   - **Mail Composer & Simulated Inbox/Sent Log** + optional **live SMTP delivery**.
3. **Admin Panel**
   - Multi-tenant management, **Signature Mode** switcher (`Cloud`, `Client Add-in`, `Combo`), **SMTP Mail Gateway** configuration & connection tester, Mail Client Add-in settings, Sent Items Update / Autoresponder / One-Click Surveys toggles, Regional Service Status, and Admin role management.
4. **Attributes Manager & My User Info**
   - Cached employee directory, profile photo uploads, **ZedTwo custom attributes** (`{ZedTwo.*}`), `Visible`/`Editable` permission matrix, bulk CSV Export/Import (`Selective` or `Overwrite` with `#empty#`), and employee self-service portal.
5. **ZedTwo Insights & One-Click CSAT Surveys**
   - Build 3/4/5-point CSAT surveys with live public `/survey/:id/rate` Thank You & comment endpoints that automatically update `Dashboard`, `Feed`, `People`, `Departments`, `Job titles`, `Cities`, and CSV exports.
6. **Mail Client Add-in Portal**
   - Downloadable add-in `manifest.xml` and live `/outlook-addin/taskpane` preview.

## Running Tests

```bash
npm test
```
