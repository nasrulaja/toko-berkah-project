# HANDOFF — Toko Berkah Android App (read this first)

> For the future assistant (and human): everything needed to resume this project
> without re-explaining. Last updated: **17 Dec 2026**. Session ended with the
> project in a clean, known state — see "Resume checklist".

---

## 1. What this project is

- **Toko Berkah POS** — Android app, classic XML (NOT Compose), multi-module:
  `app` (login, Cek Stok, scanner) + `pages` (Cek Harga, Barang Masuk, Ubah Harga, etc.).
- Repo: `github.com/nasrulaja/toko-berkah-project`, working copy at
  `C:\Users\jibri\AndroidStudioProjects\toko-berkah-project\TokoBerkah-Android-App`.
- **Fully OFFLINE on in-memory dummy data** (Supabase DB not ready — NO network
  calls, NO schema changes to the team's Supabase; data resets on app restart;
  this is accepted/expected by all).
- UI text = **Indonesian**. Assistant replies = **English, short**. Ask when unclear.

## 2. Hard workflow rules (agreed with user)

- **Batch commits only after user approves** (say what's in the batch, wait for "go").
- **User creates/merges PRs** — `main` is protected; work goes to branch
  `fix/unify-page-style`, pushed via `git push origin main:fix/unify-page-style`
  (local branch is `main`, pushed to the remote branch name above).
- **User uploads APK to MediaFire manually** — assistant has NO MediaFire access.
  Always announce builds with the phrase **"ready to upload"** (user's ritual so
  they never upload a half-baked build).
- **Figma**: user provides frames ONLY when a change needs it ("i'll mention it").
  The Figma PAT lives in the user's password manager / session notes — **never
  write tokens into this repo** (GitHub Push Protection blocks it; this doc's
  first commit `e757c4f` was rejected for exactly that). Ask the user for the
  token when a Figma call is needed. Still pending manual revocation by user:
  the OLD Figma PAT and the Render API key (both superseded 9 Dec 2026).
- User delegates direct code edits to the assistant.

## 3. Git state at session end (17 Dec 2026)

- Local `main` = **`7fe4936`** = pushed `fix/unify-page-style`:
  `7fe4936` "docs: tambah HANDOFF.md..." + `6212c65` "chore: bersihkan file mati
  + ganti aset ikon dengan logo keranjang" + 8 earlier unify-style commits.
  (First attempt `e757c4f` was rejected by **GitHub Push Protection** — this doc
  had Figma tokens in it; tokens removed, commit amended to `7fe4936`. Never
  write API tokens into this repo.)
- `origin/main` = `7714a32` — advanced past our base `28d8cd7`, so the PR needs
  **"Update branch"** before merge.
- PR creation link: https://github.com/nasrulaja/toko-berkah-project/pull/new/fix/unify-page-style
- **UNCOMMITTED: 12 files = the whole teacher-revision batch** (see §4). This is
  the single most important pending item.

```
M app/.../ScannerActivity.kt            M pages/.../BarangMasukActivity.kt
M app/.../StockCheckActivity.kt         M pages/.../UbahHargaFragment.kt
M app/res/layout/dialog_produk_detail.xml
M pages/.../Models.kt                   M pages/res/layout/activity_barang_masuk.xml
M pages/.../ProductCardBinder.kt        M pages/res/layout/item_restock_card.xml
M pages/.../ProductRepository.kt        M pages/res/layout/view_product_card.xml
                                        M pages/res/values/strings.xml
```

## 4. What the revision batch contains (built + APK-verified, NOT yet committed)

Teacher revision = 4 items, plus 4 follow-ups the user added in-session:

1. **Unit variants (liter/Kg/Buah)** — helper `unitFor(name)` in
   `pages/.../data/Models.kt`: name has `2L`-style digit+L → **liter**; digit+`kg`
   → **Kg**; else **Buah** (verified: Bimoli 2L→liter, Beras 5Kg/Gula 1kg→Kg,
   Kopi/Indomie→Buah; `500ml` stays Buah — ml conversion out of scope).
   Applied at: StockCheckActivity map+detail popup (`tvStockUnit` now set from code),
   ScannerActivity map, ProductCardBinder (`Stok Siap` + price suffix `/unit` —
   new id `tvPriceUnit` in view_product_card.xml), BarangMasukActivity badge/toast/
   summary/Isi-per-dus line/restock card (new id `tvStockUnit` in item_restock_card.xml),
   UbahHargaFragment "per unit" text. `masuk_isi_format` is now **3-arg**
   (`%1$d Dus = %2$d %3$s`).
2. **Barang Masuk restructure** (activity_barang_masuk.xml + BarangMasukActivity):
   - Isi Per Dus row MOVED below Jumlah Masuk stepper+chips, RESTYLED to match the
     other fields (label row + `bg_masuk_input` box; `chipIsiPerDus` id kept on box).
   - New read-only **Total Harga Beli** (`tvTotalBuy`) under Harga Beli
     = Harga Beli × Jumlah Masuk, live.
   - **Harga Jual** (`etSellPrice`): init `"0"`; auto = Harga Beli ÷ Isi Per Dus
     (integer div) on buy-price change AND on Isi Per Dus change
     (`renderAutoSellPrice()`); still manually editable.
   - **Floor rule**: sell price cannot be < per-unit buy price. `saveEntry()`
     blocks with toast `masuk_sell_below_cost` ("Minimal Harga Jual per Buah: Rp X").
     Empty sell field = allowed (no price write).
   - **Profit row** under "Total nilai barang masuk": label
     `masuk_profit_label` = "Total keuntungan jika semua stok terjual" (user asked
     to shorten it — do NOT lengthen), value `tvProfit` =
     Harga Jual × (stok + qty×isi) in **Long** math; `etSellPrice` has its own
     TextWatcher → renderSummary.
3. **Price format**: `strings.xml per_unit` `/1 Buah` → **`/Buah`** (binder also
   overrides per-product: `/liter`, `/Kg`).
4. **Scanner add-product (Barang Masuk only)**:
   - `btnScan` passes extra `"allow_add"` (= `ScannerActivity.EXTRA_ALLOW_ADD`;
     literal because pages can't reference app classes).
   - Unknown EAN with that extra → scanner **finishes immediately with the EAN**
     (skips its "not found" notification) → BarangMasuk
     `showAddProductDialog(ean)` — "Tambah Produk Baru": EAN read-only, **Nama**
     (required, toast if empty) + **Isi per dus** default 40 (decision: recommendation
     (a); user never objected).
   - `ProductRepository.add(ean, name, unitsPerBox)` — new @Synchronized method,
     updates `products` + `byEanIndex`, returns Product → entry card opens via
     `fromProduct()`; product appears in Cek Stok/Cek Harga. In-memory only.
   - Info banner `masuk_hint_body` rewritten (no longer says "register via Web Admin").
5. **Extras**: cart icon overhaul + dead-file cleanup (committed in `6212c65`);
   Harga Jual floor (above); profit row (above); Isi Per Dus restyle (above).

**Build**: `.\gradlew.bat assembleDebug` in `TokoBerkah-Android-App` → BUILD OK.
Final APK (only one that matches this doc):
`C:\Users\jibri\Desktop\TokoBerkah-APK\TokoBerkah-v1.0-arm64-v8a-debug.apk`
(16.8 MB, **9 Dec 7:10 PM**). Earlier same-day builds (6:53/6:59/7:05) are STALE.

## 5. Locked product decisions (do not relitigate)

- **BUAH (= unit) is the only stock truth**; dus is derived (`dus = buah / isiPerDus`);
  editing Isi Per Dus never rewrites stored stock.
- Detail screen = centered popup dialog, read-only, `bg_dialog_tag` style.
- Unit rule derives from product NAME (no DB column; see §4.1).
- Harga Beli field is ALIVE (drives Total) — a backlog note claiming otherwise was wrong.
- New-product persistence in-memory is fine (same as all dummy data).
- Version drift between demo APKs and app = non-issue, documented, no change.
- Cart logo: user's `C:\Users\jibri\Downloads\Logo Toko Berkah.png` (2064×762;
  cart = x 0..902) — used for launcher icon (adaptive fg PNG + gradient XML
  #3078D2→#01CBF9 + 5-density legacy PNGs) and login logo. Noise rule used:
  `B<150 or α<80 → transparent`.

## 6. Dummy data (ProductRepository, in-memory, resets on restart)

| Product | EAN | Price | Stock | Isi/Dus | Unit |
|---|---|---|---|---|---|
| Minyak Goreng Bimoli 2L | 8992388012493 | 34.000 | 48 | 12 | liter |
| Beras Pandan Wangi 5Kg | 8992003300891 | 75.000 | 0 | 1 | Kg |
| Kopi Kapal Api Spesial Mixx | 8991002102493 | 21.100 | 4 | 40 | Buah |
| Indomie Goreng | 0089686170733 | 3.100 | 14 | 40 | Buah |
| Gula Pasir Gulaku 1kg | 8991002107812 | 17.500 | 11 | 24 | Kg |

- **Indomie is the ONLY EAN with a valid check digit** (others fail checksum —
  real Bimoli check = 7, etc.). Printable barcode PNG ready:
  `C:\Users\jibri\Desktop\TokoBerkah-APK\barcode-indomie-0089686170733.png`
  (468×230). Physical-scanner test still pending.

## 7. Blocked / deferred backlog

1. **Device QA — blocked by user's broken USB cable** (as of 9 Dec). FIRST thing
   to check next season: is the cable fixed? Then install the 7:10 PM APK and run
   the checklist in §8.
2. **MediaFire upload** — user does it manually; on 11 Dec user was unsure whether
   the final (7:10 PM) build was uploaded. Verify.
3. PR: create + "Update branch" + user merges (after QA).
4. Refresh `docs/screenshots/android-*.png` if layouts changed (old `01-07` set is
   intentionally kept — user said they're different).
5. Physical barcode test; release/shipping decision; version bump for public APK.

## 8. Device QA checklist (for when cable works)

1. Home-screen icon + login logo = cart.
2. Cek Harga cards: Bimoli `48 liter` + `Rp 34.000 /liter`; Beras `Kg`; Kopi/Indomie `Buah`.
3. Cek Stok detail popup: unit label + `≈ X dus (isi N liter)`.
4. Barang Masuk entry order: Jumlah Masuk → stepper → chips → **Isi Per Dus box**
   → Harga Beli → **Total Harga Beli** → Harga Jual (starts `0`) → summary box
   with **Total keuntungan jika semua stok terjual** row.
5. Type Harga Beli 24000 → Harga Jual auto `600`; Total Harga Beli & profit row update live;
   set Harga Jual `500` → Simpan → blocked toast with minimum.
6. Scan unknown EAN on Masuk (or scanner "input manual" + random code) →
   "Tambah Produk Baru" dialog → name+isi → entry card → Simpan → product in Cek Stok.
7. Isi Per Dus edit dialog still works (chip is now a full-width input-style box).

## 9. Build / QA tooling quirks

- Build: `cmd /c ".\gradlew.bat assembleDebug > build_err.txt 2>&1"` then grep
  `^e: |error:|FAILED` (workdir = `TokoBerkah-Android-App`).
- adb: `C:\Users\jibri\AppData\Local\Android\Sdk\platform-tools\adb.exe`,
  device serial was `s8mncm9twocae6us`; USB drops intermittently — restart adb
  server, user taps Allow on unauthorized prompts.
- Screenshots: `cmd /c "$adb exec-out screencap -p > file.png"` (PowerShell
  `$bytes =` corrupts binary). Cross-verify with `uiautomator dump` +
  `dumpsys topResumedActivity`. **Ask user to keep hands off the phone during QA**
  (touching it causes stale-frame contradictions).
- QA tap coords (px): login 40,1139,1040,1280; navbar y≈2324 (x=207 Cek Harga,
  540 Cek Stok, 873 Masuk); dialogs by `@text`; chip `@text='Sembako'`;
  scanner back = `btnBack`.
- Icon regen scripts: `C:\Users\jibri\AppData\Local\Temp\opencode\icon-work\`
  (`generate.ps1`, `barcode.ps1`, `analyze.ps1`).
- Temp Wi-Fi APK server (python http.server :8000) was one-off; already stopped.

## 10. Resume checklist (do in order)

1. `git status` — expect exactly the 12 files in §3; if different, re-read them.
2. Build (`assembleDebug`) → if OK, ask user to approve **commit + push** of the
   revision batch to `fix/unify-page-style`.
3. Cable fixed? → install Desktop APK → run §8 QA → fix anything → rebuild →
   announce **"ready to upload"**.
4. Confirm MediaFire has the final build; user uploads if not.
5. PR: new/Update branch → user reviews & merges.
6. Then backlog §7 items 3–5.
