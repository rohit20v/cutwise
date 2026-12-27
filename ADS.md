# Ads: owner's guide

CUTWISE ships **with no ads active**. The code for ads exists and is tested, but nothing is shown, no space is reserved and no third-party code is loaded until you add real IDs in `src/game/ads/config.ts` (see [Step by step](#step-by-step-once-you-have-accounts)). Ads here are *optional*: the player can watch one for an extra hint or to try a theme. Nobody is forced to watch anything.

**Ad UI stays hidden until a provider is configured**: with no active provider the shop shows chip prices only, the hint sheet offers chips only and Settings has no Ads section.

## How ad money works (plain words)

- An **impression** is one ad shown. Networks pay per 1,000 impressions (**eCPM**, "effective cost per thousand"). A **click** can pay extra on some ad types, but you only get paid for what the ad's buyer agreed to pay for.
- **Rewarded video** (the player chooses to watch for a reward, as here) pays the most per view and players tolerate it best.
- **Interstitials** (full-screen between levels) pay well but annoy players. Not used here.
- **Banners** pay the least per view but are always on screen.
- Rates depend heavily on country, platform (iOS usually above Android, mobile above web), season and your audience size. Do not plan on a number until you have real data.
- **Cost**: integrating is free. The ad network keeps a share of what advertisers pay; you get the rest. Check each network's current terms for the exact split.
- **Never click your own ads** and never ask friends to: it is the quickest way to get an account banned. During development use *test* ad units only.

## Do I need a backend?

No. Rewards are granted on the device. That is fine for a single-player game. Optional extras:

- **Server-side verification (SSV)** of rewarded ads (AdMob can call your server when a reward is earned) only matters if rewards have real value or you want to stop cheating. Not needed for hints and themes.
- A small **website** is needed for `app-ads.txt` (mobile) / `ads.txt` (web): a text file listing who may sell your ad space, and for a **privacy policy** page (required, see checklist).

## Where to run ads: options and recommendation

| Platform | Recommended | Notes |
| --- | --- | --- |
| iOS / Android (Capacitor) | **Google AdMob** via the community plugin `@capacitor-community/admob` | Rewarded + banner. Add mediation later (AppLovin MAX or Unity LevelPlay) to get several networks bidding for more revenue. |
| Web | **Google Ad Placement API (H5 Games Ads)** for rewarded ads, **AdSense** display unit for the side banner | H5 Games Ads needs approval from Google and a site with real traffic. AdSense needs an approved site too. |
| Game portals | CrazyGames / Poki SDKs if you publish there | Their SDKs replace the web setup: you use *their* ad calls and they pay you a share. Add a provider in `src/game/ads/` then. |

Start with **AdMob on mobile** (self-service, fastest). Do the web later: approval takes time and the web has the lowest rates.

## Compliance checklist (do before real ads go live)

- [ ] **Privacy policy** on a public URL, naming the ad network and what it collects. Link it in the store listings.
- [ ] **GDPR / UK consent** for EEA, UK and Switzerland users: use Google's **UMP** (User Messaging Platform, free, built into AdMob) or another certified **CMP**. The in-app "Personalised ads" switch in Settings is only a stored preference (default OFF), **not** legal consent. Real consent must come from the CMP, which should run before the first ad request.
- [ ] **iOS App Tracking Transparency (ATT)** prompt (`NSUserTrackingUsageDescription` in `Info.plist`) if you want personalised/identifier-based ads on iOS.
- [ ] **Children**: decide whether the game targets children. If it does (or mixed audience), COPPA / Google Play Families Policy / Apple Kids rules apply: only family-certified ad settings, no personalised ads. Mark requests with the child-directed flags in AdMob if so.
- [ ] **Google Play**: declare "Contains ads" and complete the **Data safety** form (advertising ID, ad network data).
- [ ] **App Store**: fill in the **App Privacy** labels (tracking, identifiers) to match the SDKs you add.
- [ ] Use **test ad unit IDs** while developing (Google publishes sample IDs in the AdMob docs); switch to real IDs only for release builds.
- [ ] Publish `app-ads.txt` / `ads.txt` on your developer website.
- [ ] Never click your own ads.

## What the player sees

- **Hints**: 2 free hint unlocks per local calendar day (reset at local midnight). One unlock covers every hint step of that level attempt (tip, pencil lines, solution replay; it also survives Restart). The Hint button shows the number left. When none are left a sheet offers "Watch a short ad for a hint" (rewarded, opt-in), "Use 25 wood chips" (when affordable) and Cancel. Timed modes and custom/editor levels have no hints.
- **Themes** (from `item.unlock` in the catalogue): `{kind:'ads', watches:n}` owned forever after n rewarded ads (progress "2 of 3 ads"); `{kind:'rental', hours:24}` one ad unlocks it for 24 h with a live "Ends in 23 h" label. If the item also has a chip `price`, both routes are offered. Expired rentals are removed on app start, on returning to the app (`visibilitychange`) and when the Shop opens; an equipped rented item then reverts to the slot default. No timers poll in the background.
- **Boosters** (v1.0). Every rewarded ad is opt-in ("watch to get"); with no ad provider the same action costs wood chips, so nothing is hidden. Chip prices: Boost 30, Second Chance 25, Lucky crate 40, Streak Keeper 30, wheel charge 20, Happy Hour charge 15 (`PRICES` in `src/game/boosters/ids.ts`).
  - **Boost** (game screen, beside Hint): one per level attempt. A rewarded ad (placement `booster`) or chips reveals one random booster that is useful right now, or the player picks one from their stash for free. Laser Guide, X-Ray, Par Shield (one cut over par keeps three stars), Golden Saw (this level pays ×2 chips and XP).
  - **Second Chance** (`second-chance`): +15 s on the Time attack / Rush time's-up panel, once per run. **Lucky crate** (`crate`): after every campaign solve, odds shown first (60 % chips 20–60, 30 % booster, 10 % 24 h theme rental). **Streak Keeper** (`streak`): when a 3-star streak of 3 or more just broke.
  - **Bonus screen** (Home → Bonus): **wheel** and **Happy Hour** each take three charges (a rewarded ad, placements `wheel` / `happy-hour`, or chips, each). The third charge spins the wheel (odds shown) or starts 30 min of ×2 chips. Wheel is then locked for 1 h; Happy Hour can be charged again 1 h after activation. Cycles are unlimited. Both use the device clock (no anti-cheat; saved timestamps are clamped to at most one wait ahead).
  - Chip multipliers: Golden Saw ×2 and Happy Hour ×2 stack to **×3 chips, never ×4** (XP only has Golden Saw's ×2).
- **Banners**: only when a provider supports them. Phones (viewport < 720 px or native app): a 50 px strip *below* the toolbar of the game screen, at least 16 px from it, never over the board. Desktop (≥ 1100 px wide and ≥ 680 px tall): one side slot in the **right** gutter (160 px wide up to 1279 px, 300 px from 1280 px) on Home, Level select and the game; the left gutter keeps the cutting-plans backdrop. No banners in Settings, Workshop, Modes, Editor, and none shown (space kept so nothing jumps) while a sheet or dialog is open or during a replay. Banners are not focusable by the game and are labelled "Advertisement".
- **Settings → Ads**: plain explanation, the personalised-ads preference (default off) and a disabled "Remove ads — coming soon" (future in-app purchase).

### Limits you should know

- There is no backend, so the daily hint allowance uses the device clock. A player who changes the phone's date gets more free hints. This is accepted: hints are a convenience, not a paid item. (Rental expiry is clamped to 48 h from the moment the save is read, so a corrupted or hand-edited save cannot grant a long rental, but a clock set backwards can extend one.)
- With **no ad provider** (today's default) the daily limit still applies; the fallback is paying 25 wood chips, which are earned by playing. If you would rather have unlimited hints while no ads are configured, say so and the limit can be bypassed when `ads.provider.name === 'none'`.

## What is implemented vs. stubbed

| Piece | State |
| --- | --- |
| `none` provider (default) | Done. No ads, no layout, no network. |
| `test` provider | Done, **development builds only**, enabled with `?testads` in the URL (e.g. `http://localhost:5173/?testads`). Rewarded = in-app dialog with a 5 s countdown; banners = labelled placeholders. Excluded from production builds. |
| Hints, rentals, ad-watch unlocks, settings, consent preference | Done and unit/e2e tested. |
| `admob.ts` | **Scaffold**, never run against a real network. Detects `window.Capacitor.Plugins.AdMob` at runtime; needs the plugin installed and IDs in config. Maps rewarded and bottom banner. Untested against the real plugin: review its calls against the plugin's current README when you add it. |
| `web.ts` | **Scaffold**, never run against Google. Injects Google's single script only when a publisher id is configured **and** the user switched on the consent preference. Rewarded through `adBreak`, side banner through an AdSense `<ins>`. |
| UMP / CMP, ATT prompt | **Not implemented.** Required before real ads; see checklist. |
| Server-side verification, remove-ads purchase | Not implemented. |

### Which ad was for which feature

Every rewarded request carries its placement (`hint`, `unlock`, `booster`, `second-chance`, `crate`, `streak`, `wheel`, `happy-hour`) through `ads.provider.showRewarded(placement)`. The reward is granted only by the code that made that request, when its own promise resolves `rewarded`, so a wheel ad can never pay a crate. In `src/game/ads/config.ts` you can optionally give each placement its own AdMob rewarded unit (`admob.<platform>.rewardedUnits`, falling back to `rewardedId`) and, for the web build, a report name (`web.placementNames`, falling back to the placement id). `admob.ts` and `web.ts` apply those mappings, which is what lets you see eCPM and fill per feature in the ad network's reports.

## CSP and the service worker

The game's CSP (see `SECURITY.md`) is **unchanged** and blocks every ad network, on purpose. Only when you enable a real provider do you widen it, and only for that platform. Google's ad domains change over time: start with the lists below, run the page with the console open, and add what the CSP violation messages ask for (Google documents its current list for AdSense / Ad Manager).

**Native (AdMob in Capacitor)**: the ad is drawn by the native SDK outside the web view, so **no CSP change is needed** for AdMob.

**Web (Ad Placement API / AdSense)**, added to `index.html` CSP *and* `public/_headers`:

- `script-src`: `https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://www.googletagservices.com https://partner.googleadservices.com https://tpc.googlesyndication.com`
- `frame-src`: `https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.safeframe.googlesyndication.com https://www.google.com`
- `img-src`: `https:` (ad creatives come from many hosts; this is the one broad relaxation)
- `connect-src`: `https://pagead2.googlesyndication.com https://*.g.doubleclick.net https://*.adtrafficquality.google`
- `style-src` already allows inline styles. `worker-src` stays as is.

Also loosen `Permissions-Policy` / COOP only if the network's docs ask you to.

**Service worker (`public/sw.js`)** only caches same-origin GET responses of type `basic`, so ad requests (cross-origin) are never cached already. Keep it that way: do not add ad hosts to any cache list, and do not precache the ad script. Ads cannot show offline; the game falls back to chips for hints, and Watch-ad buttons are disabled with an explanation.

## Step by step once you have accounts

### Mobile (AdMob)

1. Create an AdMob account, add your iOS and Android apps, create one **Rewarded** and one **Banner** ad unit per platform. Note the app IDs (`ca-app-pub-…~…`) and ad unit IDs (`ca-app-pub-…/…`).
2. Install the plugin (not done yet, by design): `npm install @capacitor-community/admob` then `npx cap sync`.
3. Native setup per the plugin README: Android `AndroidManifest.xml` `com.google.android.gms.ads.APPLICATION_ID` meta-data; iOS `Info.plist` `GADApplicationIdentifier`, `SKAdNetworkItems`, and `NSUserTrackingUsageDescription`.
4. Put the IDs in `src/game/ads/config.ts` under `admob.ios` / `admob.android` (`appId`, `rewardedId`, `bannerId`). While testing, use Google's published sample IDs, not yours.
5. Add the UMP consent flow (the plugin exposes `requestConsentInfo` / `showConsentForm`) at startup before the first ad request, and the ATT prompt on iOS.
6. Build, run on a real device, check the rewarded flow, the bottom banner and that closing an ad early grants nothing.
7. Swap in production IDs for the release build, fill in the Play and App Store privacy forms, publish `app-ads.txt`.

### Web (optional, later)

1. Get the site approved in AdSense and apply for H5 Games Ads in the same account.
2. Set `web.publisherId` (`ca-pub-…`) and, for the side banner, `web.sideSlotId` in `config.ts`; keep `testMode: true` until approved.
3. Add the CSP entries above, add `ads.txt` to the site root, add a CMP for EEA/UK visitors (the web build loads nothing until the player turns on the preference in Settings, but a CMP is still required before serving personalised ads).
4. Set `testMode: false` for production.

### Later

- Mediation (AppLovin MAX / Unity LevelPlay) means a new provider file behind the same `AdProvider` interface in `src/game/ads/ads.ts`, chosen in `src/game/ads/init.ts`.
- Remove ads: a one-time in-app purchase that sets a flag and makes `initAds()` pick the `none` provider.
