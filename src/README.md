# Real Estate Management Application — `src` folder

React Native app (Expo SDK 58) for three kinds of users — **Buyer**, **Seller** and **Agent** —
for properties **for sale** and **for rent**. The data is stored in a Supabase (PostgreSQL)
database, connected the same way as in the course example *Database connection* (`dbconnect2`).

Team: Noah Faelens (Buyer), Viet Duy Le Derenne (Seller, lifecycle, agent multi-property),
Tristan (Agent).

## Run it

This folder is the app's `src`. In the full project (GitHub: `Oxinoah/Real-estate-management-app`):

1. `npm install`
2. `.env` with `SUPABASE_URL` and `SUPABASE_ANON_KEY`
3. Run the SQL files of the `supabase/` folder once, in order (schema, 02 core tables,
   03 accept rental, 04 lifecycle, 05 withdraw, 06 feedback), then `seed_demo.sql` once several
   accounts per role have been created with Sign up
4. `npx expo start`, then scan the QR code with **Expo Go**
5. Unit tests: `npm test`

## Folders

| Folder | Content |
|---|---|
| `assets/` | images used by the app (logo) |
| `components/` | shared UI: `Screen`, `TabBar`, `Photo`, `StatusBadge`, `RequestDiscussion` (seller ↔ agent messages), `agent/AgentUI` (buttons, cards, fields, filter chips) |
| `screens/` | one file per screen: login, sign up, Buyer screens, `SellerHomeScreen` + `seller/`, `AgentHomeScreen` + `agent/` |
| `services/` | database access per role (`seller/sellerService.js`, `agent/agentService.js`) and the seller ↔ agent discussion (`messages.js`) — the Supabase client is passed in, so they can be tested without network |
| `utils/` | `agent/rules.js` (listing lifecycle, validation, statistics, filters), `format.js` (prices, statuses) |
| `hooks/` | loading / action state for the Agent and Seller screens |
| `lib/` | Supabase client (`supabase.js`) and profile lookup after login (`profile.js`) |

## Main features

- **Login** with e-mail and password, **Sign up** with a role, **Forgot password** (reset e-mail),
  the session is kept on the phone.
- **Buyer**: browse with filters (price range, location / keyword, property type, sale or rent),
  property details with photos, favourites, enquiries, viewing requests, offers (sale) and rental
  applications with move-in date and notes, *My Activity* to follow everything and withdraw a
  pending offer / application.
- **Seller**: my properties with status filter, create / edit / delete a listing, publish,
  withdraw, accept or reject offers and applications, confirm viewings, answer enquiries,
  status history.
- **Agent**: several properties at once (summary, search, filters, requests to answer, select
  several to assign / release, previous / next), edit and moderate listings, answer enquiries,
  decide offers / applications / viewings, statistics (active listings per seller, average sale
  price and rent, offers per property).
- **Listing lifecycle**: Draft → Active → Under offer → Sold / Rented. Accepting one offer rejects
  the others; Sold / Rented are final; price, type and location are locked after *Under offer*;
  every change is saved in the status history. Checked in the app (`utils/agent/rules.js`) and in
  the database (triggers in `supabase/schema_04_lifecycle.sql`).
- **Advanced**: organisation of viewings (request, confirm / decline, follow-up).
- **Teacher feedback**: several accounts per role in the demo data, only the seller allocates an agent
  to a listing (agents cannot assign themselves), an offer cannot be below 60% of the asking price, and each offer / application has a discussion:
  buyer ↔ agent (agent ↔ seller to keep the seller informed), or buyer ↔ seller when no agent is allocated (`services/messages.js`, `components/RequestDiscussion.js`).

## References used during development

- Course material: *RNLecture1*, *RNLecture2*, the navigation examples (drawer, bottom tabs, stack
  and passing data between screens) and the *Database connection* Snack (`dbconnect2`).
- React Native documentation — core components, `StyleSheet`, `ScrollView`, `TextInput`,
  `Pressable`, `Image`: https://reactnative.dev/docs/components-and-apis
- React documentation — hooks (`useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`):
  https://react.dev/reference/react
- Expo documentation — Expo Go, `expo start`, SDK 58: https://docs.expo.dev
- Supabase JavaScript client — auth, select / insert / update / delete, RPC:
  https://supabase.com/docs/reference/javascript
- Supabase / PostgreSQL — Row Level Security policies and triggers:
  https://supabase.com/docs/guides/database/postgres/row-level-security
- `react-native-safe-area-context`: https://github.com/th3rdwave/react-native-safe-area-context
- Node.js test runner (`node:test`) for the unit tests: https://nodejs.org/api/test.html
- Sample property photos: Unsplash (https://unsplash.com), linked by URL.
- AI assistant (Claude, Anthropic) used for help with code, debugging and documentation.
