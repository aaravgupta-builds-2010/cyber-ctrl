# Cyber CTRL — Take Control Before You Pay

**Creator:** Aarav Gupta  
**Platform:** Mobile-first responsive web application + installable PWA  
**Stack:** React, TypeScript, Vite, Tailwind CSS, Framer Motion, Vercel Serverless Functions, Google Gemini API (Free Tier)

Cyber CTRL protects parents, grandparents, and families from digital scams by helping them pause, inspect suspicious messages/calls/links/QRs, verify callers with a Family Safe Word, and alert trusted family members before transferring money or sharing sensitive details.

---

## Implemented Features (All 11 Core Groups + 4 Enhancements)

1. **AI Scam Checker (`Check -> AI Scam Checker`)**: Deterministic local rules engine (EN/HI/Hinglish) + 5 quick screening questions + optional consented Gemini AI second opinion. Never declares any message or transaction "safe", and AI can never downgrade deterministic warnings.
2. **Family WhatsApp Alerts (`Family`)**: Multiple locally stored trusted contacts with `+country-code` validation, one-tap `wa.me` masked alerts, "Alert Next Contact" queue, and direct `tel:` call buttons. Never claims automatic sending or read receipts.
3. **Always-Visible Panic Button**: Fullscreen `STOP. DON'T PAY.` screen with calm breathing countdown, `1930` cyber helpline button, trusted-family calling/WhatsApp alerts, and **"I Already Paid"** recovery steps linking to `https://cybercrime.gov.in/` and Complaint Kit.
4. **Screenshot & QR Checker (`Check -> Screenshot & QR`)**: Image upload preview with interactive black-box redaction and crop canvas before optional consented Gemini analysis + rules-only fallback; on-device QR decoding (`jsQR` + native `BarcodeDetector`) via image upload, live camera, or manual paste, with `upi://pay` parsing (`NOT VERIFIED` badge, never initiates payments).
5. **Link & UPI Checker (`Check -> Link & UPI`)**: Pure pattern inspection for lookalike domains, URL shorteners, raw IP addresses, Punycode/homoglyphs, `@` spoofing, suspicious TLDs, and scam-lure UPI IDs without ever opening links or labeling them "safe".
6. **Interactive Scam Drill (`More -> Interactive Scam Drill`)**: 8 realistic fictional scenarios (Digital Arrest, Fake KYC, Investment Group, Fake Job Offer, Lottery, Parcel, Relative in Trouble, Refund QR) + the **5 Scam Stop Signs** (Money, Hurry, Secrecy, Authority, Links) + local points and badges.
7. **Complaint Kit (`More -> Complaint Kit`)**: Record date/time, amount, transaction/UTR ID, suspect phone/UPI, description, evidence notes, and an editable incident timeline; copy draft or download a Unicode-safe PDF (English & Hindi) for self-submission at `https://cybercrime.gov.in/` or `1930`.
8. **Hindi & English Voice Mode**: Complete bilingual UI (`EN` / `हिंदी`) plus Web Speech API speech-to-text and text-to-speech with clear error messages and typing fallbacks.
9. **Live Call Guard (`Live Guard` — Priority Feature)**: Speakerphone-based live speech recognition matching English, Hindi, and Hinglish scam expressions (digital arrest, CBI/police/customs, secrecy, OTP, screen sharing/AnyDesk, safe-account transfer) with instant STOP warning, `1930` call, WhatsApp alerts, vibration, zero audio storage, automatic transcript wipe on Stop (unless saved to Complaint Kit), and a Typed On-Call Checklist fallback.
10. **Clipboard Checker (`Home -> Check What I Copied`)**: Reads clipboard only on explicit user click (never in the background) and provides an instant paste fallback if permission is denied.
11. **Family Safe Word (`Family`)**: Local-only verification question and secret word (hidden by default, never sent to Gemini or servers) + "Test the Caller" guide.
12. **Additional Enhancements**: Genuine **Protection Dashboard**, **Senior-Friendly Mode** (20px+ body text, 56px+ touch targets), **Privacy Centre** with **Delete My Data**, and offline **Scam Awareness Cards**.

---

## Local Development Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Run locally (rules-only works immediately without any API key)
```bash
npm run dev
```

### 3. Configure optional Gemini AI (free tier)
Create a `.env.local` file in the project root (never commit this file — it is already in `.gitignore`):
```env
GEMINI_API_KEY=your_google_ai_studio_api_key_here
```
To test the Vercel serverless endpoint (`api/analyze.ts`) locally, use the Vercel CLI:
```bash
npx vercel dev
```
If `GEMINI_API_KEY` is omitted or free-tier quota is exhausted, Cyber CTRL automatically continues with full deterministic rules-only protection.

### 4. Build & Test
```bash
npm run lint
npm run build
npm test
```

---

## GitHub Setup & Push Instructions (After User Confirmation)

Before pushing, always verify no secrets are tracked:
```bash
git status
git check-ignore -v .env.local
```
Initialize and push to GitHub:
```bash
git init
git add .
git commit -m "Initial Cyber CTRL release"
git branch -M main
git remote add origin https://github.com/<your-username>/cyber-ctrl.git
git push -u origin main
```

---

## Vercel Deployment Instructions (Zero-Cost Free Tier)

1. Push your repository to GitHub (ensuring `.env.local` is NOT committed).
2. Go to [Vercel](https://vercel.com), click **Add New Project**, and import your `cyber-ctrl` GitHub repository.
3. Keep the detected Vite framework preset (`Build Command: npm run build`, `Output Directory: dist`).
4. Under **Project Settings -> Environment Variables**, add:
   - `GEMINI_API_KEY` = your Google AI Studio free-tier API key (Production / Preview / Development).
   - Optional: `GEMINI_MODEL` = `gemini-flash-latest` (default).
5. Click **Deploy**. All `/api/analyze` requests run server-side on Vercel; `GEMINI_API_KEY` is never included in the browser bundle.

---

## Known Browser Limitations

- **Live Call Guard & Native Calls**: Web browsers cannot detect incoming cellular/WhatsApp calls or draw overlays over the native phone dialer. Users must place suspicious calls on speakerphone and keep Cyber CTRL open.
- **Speech Recognition (`SpeechRecognition`)**: Supported primarily in Chromium-based browsers (Chrome, Edge, Android Chrome). Firefox and some iOS webviews do not support Web Speech STT; Cyber CTRL displays a clear error and provides typing + the Typed On-Call Checklist fallback. Furthermore, Chrome/Edge Web Speech API may process voice audio on browser-vendor speech servers.
- **Clipboard Read (`navigator.clipboard.readText`)**: Requires user gesture and browser permission; Firefox or strict privacy browsers may block direct reads, in which case Cyber CTRL opens an inline paste box.
- **QR Live Camera (`getUserMedia`)**: Requires HTTPS (or `localhost`) and camera permission; image upload and manual QR/UPI text paste remain available as fallbacks.
- **PWA Installation**: Supported in Chromium desktop/mobile and Safari ("Add to Home Screen" on iOS).
