---
name: frontend-design
description: Enforces AegisChat UI/UX design system before writing React/Tailwind components: read docs/design-system/DESIGN_SYSTEM.md, design-preview.html, and real references/, use shadcn/ui + Lucide + Recharts, follow Aegis Sapphire (#2563EB) + Cool Slate + shadcn-admin layout, and prevent AI-slop aesthetics.
---

# AegisChat Frontend Design & Anti AI-Slop Rules

## 1. Mandatory Pre-Coding Steps
Before creating or editing any component in `frontend/src/`:
1. Read `docs/design-system/DESIGN_SYSTEM.md`.
2. Inspect `docs/design-system/design-preview.html` and the real screenshots in `docs/design-system/references/` (`ref-chat-layout.png`, `ref-blur-warning.png`, `ref-admin-dashboard.png`, `ref-model-metrics.png`).
3. Use official SVG brand assets from `docs/design-system/logo.svg` (Chat-Shield Monogram) and `docs/design-system/logo-wordmark.svg`.

## 2. Required Component Stack
- **UI Primitives:** `shadcn/ui` components in `src/components/ui/` (`Button`, `Dialog`, `Badge`, `Table`, `Tabs`, `Switch`, `Card`, `Tooltip`, etc.). Do not reinvent primitives when a `shadcn/ui` component exists.
- **Styling:** `TailwindCSS` with the exact CSS tokens from `DESIGN_SYSTEM.md`.
- **Icons:** `Lucide React` only (consistent stroke width). Never use Unicode emojis (`🔥`, `🛡️`, `⚠️`) as UI icons inside buttons, badges, nav items, or status pills.
- **Charts:** `Recharts` for F1 progression (`v1.0 -> v1.1`) and 4-class probability distributions (`Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault`).
- **Typography:** `Be Vietnam Pro` / `Inter` with proper Vietnamese diacritics rendering, plus `JetBrains Mono` for metrics/hashes.

## 3. Approved Visual Palette — Aegis Sapphire + Floating Islands
- **Unified App Shell (`Chats`, `Friends`, `Admin Queue`, `Models & Retrain`):**
  - Wallpaper: Light `Aegis Ice` (`#DCE8F8`) / Dark `Aegis Midnight` (`#0B1120`); Floating Islands & Admin Cards: `#FFFFFF` (Dark `#111827`), Surface/Minor Box `#F1F5F9` (Dark `#1E293B`), Hairline Border `#E2E8F0` (Dark `#1E293B`), Primary Text `#0F172A` (Dark `#F8FAFC`), Secondary Text `#64748B` (Dark `#94A3B8`).
  - Brand Primary `#2563EB` (hover `#1D4ED8`, active tint `#EFF6FF`, tint text `#1E40AF`).
  - Semantic moderation status colors: `Safe` (`#15803D`), `Blurred / Warning` (`#B45309`), `Blocked / Danger / Timeline` (`#DC2626`).
- **Sensitive Media Overlay (`BLURRED` for `ADULT`):** Follow `ref-blur-warning.png` — neutral translucent dark veil (`bg-slate-900/75 backdrop-blur-md`), crisp `EyeOff` icon, concise warning label, and a compact pill `"Xem ảnh"` button.

## 4. Strict Anti AI-Slop Bans
- **NEVER** use dark neon purple/blue/cyan gradients, glowing borders, or colorful glassmorphism blobs.
- **NEVER** crowd screens with oversized drop shadows or decorative marketing hero cards inside workspace/chat/admin views.
- **NEVER** expose a "Reveal / Unblur" button or render `<img>`/`<video>` when `accountType === 'MINOR'` and `status !== 'SAFE'`, or when `status === 'BLOCKED'` (`mediaUrl === null`).
