# LangLookup

Language Exchange & Social Learning web application built with React 19, TypeScript, Tailwind CSS v4, Express, Socket.io, Cloud Firestore, Firebase Auth, and the Gemini API.

## Project Structure

```
server.ts                     # Express + Socket.io + Vite/static entry point
server/
  firebaseAuth.ts             # IAM-free Firebase ID token verifier
  gemini.ts                   # Server-side Gemini API service
  httpHelpers.ts              # Auth lookup, error formatting, PII stripping
  seedData.ts                 # Pre-seeded partners & starter demo content
  socket.ts                   # Socket.io presence, typing & partner reply lock
  store.ts                    # Local JSON persistence for Demo Preview mode
  routes/
    health.ts                 # GET /api/health
    auth.ts                   # /api/auth/*
    users.ts                  # /api/users/*
    chats.ts                  # /api/chats/*
    moments.ts                # /api/moments/*
    vocab.ts                  # /api/vocab/*
    ai.ts                     # /api/ai/* (translate, grammar, roleplay, partner-reply)

src/
  App.tsx                     # Root session, cloud/demo orchestration & navigation
  main.tsx                    # React entry wrapped in ErrorBoundary
  index.css                   # Tailwind v4 theme & custom utilities
  lib/
    firebase.ts               # Firebase App, Auth, Firestore & error handler
  components/                 # Feature views & shared UI (barrel: index.ts)
  hooks/                      # useSpeech, useTheme, useVoiceRecorder (barrel: index.ts)
  services/                   # api.ts (REST + Bearer token) & firestoreService.ts
  types/                      # Shared frontend & backend TypeScript interfaces
  utils/                      # languageLogic, validation bounds & unit tests

firebase-blueprint.json       # Firestore data model blueprint
firestore.rules               # Hardened Firestore security rules (PII-isolated)
firestore.rules.test.ts       # Static security audit tests
security_spec.md              # Security invariants & adversarial payload spec
```

## Key Features
- **Authentication**: Google Sign-In backed by Firebase Auth + Cloud Firestore (with PII-isolated private/public user records), plus a local **Demo Preview** option.
- **Connect**: Searchable language partner directory with native/learning language, proficiency, and online filters.
- **Chat**: Real-time messaging, voice notes, inline sentence correction diffs, instant translation + transliteration, AI grammar check, Web Speech pronunciation, and live AI language partner replies in each partner's native language.
- **Moments**: Social learning feed with `For You`, target language, and `All` tabs, likes (atomic in Firestore), comments, translate, listen, and inline `Correct Post`.
- **Learn Hub**: Personal Vocabulary Vault with 3D flashcard flip review and 6 guided AI roleplay scenarios.

## Scripts
- `npm run dev` — Run Express + Socket.io + Vite dev server on port 3000.
- `npm run build` — Build production frontend bundle to `dist/`.
- `npm run start` — Start server.
- `npm run lint` — Type-check with `tsc --noEmit`.
