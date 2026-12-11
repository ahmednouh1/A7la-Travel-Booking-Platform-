# A7la Travel Booking Platform

Software Project I – Winter 2026, German International University (GIU)

A full-stack travel planning and booking platform with flight and hotel search and booking, Stripe payments and refunds, itinerary planning with budgets, a travel blog, and admin moderation. The repository includes a NestJS REST API and a Next.js web frontend.

---

## Tech stack

| Layer | Technology |
|---|---|
| Backend | NestJS (TypeScript), modules, controllers, services, schemas |
| Frontend | Next.js and React (TypeScript) |
| Database | MongoDB Atlas (Mongoose) – one shared team database |
| Auth | JWT stored in an **httpOnly cookie** (`access_token`), role-based guards |
| Payments | Stripe (**test mode**) |
| Exchange rates | FXRatesAPI (called only from the backend) |
| API docs | Swagger UI |

---

## Repository structure

```
A7la-Travel-Booking-Platform-/
├── backend/
│   ├── src/                 # NestJS source, one folder per feature module
│   ├── reference-data/      # Official CSVs: Countries, Cities, Airports, Attractions
│   └── test/
├── frontend/                # Next.js web application
├── docs/
├── AI_PROMPTS.txt           # AI usage log (required by the course)
├── .env.example             # Environment variable names (no secrets)
└── README.md
```

---

## Setup (step by step)

### 1. Requirements
- Node.js 20 or newer (`node -v`)
- npm (`npm -v`)
- Git

### 2. Clone and install
```bash
git clone https://github.com/ahmednouh1/A7la-Travel-Booking-Platform-.git
cd A7la-Travel-Booking-Platform-
git checkout develop
cd backend
npm install
cd ../frontend
npm install
```

### 3. Create `backend/.env`
Copy the template and fill in the values (the team shares them privately):
```bash
cp ../.env.example .env
```

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | ✅ | MongoDB Atlas connection string (database `travel`) |
| `JWT_SECRET` | ✅ | Secret used to sign the login token |
| `PORT` | | API port (default `3001`) |
| `FRONTEND_URL` | | Allowed CORS origin (default `http://localhost:3000`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for seeding | First admin account |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | for payments | Stripe **test mode** keys |
| `FXRATES_API_KEY` | for budgets | FXRatesAPI key for currency conversion |
| `FLIGHT_HOLD_DURATION_MINUTES` | | Flight seat hold duration (default `15`) |

> `backend/.env` is in `.gitignore` and must never be committed.

The frontend uses `http://localhost:3001/api` by default. To use a different API URL, set `NEXT_PUBLIC_API_URL` in `frontend/.env.local`.

### 4. Seed the database
From `backend/`:
```bash
npm run seed:reference-data   # countries, cities, airports (with IANA time zones), attractions
npm run seed:admin            # creates the first ADMIN from ADMIN_EMAIL / ADMIN_PASSWORD
```
Both scripts are safe to run again (they do not create duplicates). Admins cannot self-register, so `seed:admin` is the only way to create the first admin.

### 5. Run the applications
Start the backend from `backend/`:
```bash
npm run start:dev
```
- API base URL: `http://localhost:3001/api`
- **Swagger UI: http://localhost:3001/api/docs**

In a second terminal, start the frontend from `frontend/`:
```bash
npm run dev
```
- Web application: `http://localhost:3000`

### 6. Run checks
From `backend/`:
```bash
npm test
```
From `frontend/`:
```bash
npm run lint
npx tsc --noEmit
npm run build
```

---

## Using Swagger

1. Open **http://localhost:3001/api/docs**.
2. **Log in** with `POST /api/auth/login`. The response sets the `access_token` httpOnly cookie, and the browser sends it automatically with every next request in Swagger.
3. Call protected endpoints. Without login they return **401**, and with the wrong role they return **403**.
4. `POST /api/auth/logout` clears the cookie.

### Roles
| Role | How to get one |
|---|---|
| `USER` (traveler) | `POST /api/auth/register` |
| `ADMIN` | `npm run seed:admin` |
| `AIRLINE_MOD` / `HOTEL_MOD` | Created by an admin with `POST /api/admin/moderators` (assigned to exactly one airline or hotel) |

### Testing payments without a frontend (Stripe test mode)
1. Create a hotel or flight booking (it starts as `PENDING_PAYMENT` with a temporary hold).
2. `GET /api/bookings/:type/:id/policies`, then `POST /api/bookings/:type/:id/accept-policies`.
3. `POST /api/payments` with `testCard: "success"` (or `"declined"` to simulate a failed payment).
4. To receive the Stripe webhook locally, run the Stripe CLI:
   ```bash
   stripe listen --forward-to localhost:3001/api/payments/webhook
   ```
   and put the printed `whsec_...` value in `STRIPE_WEBHOOK_SECRET`.
5. The booking becomes `CONFIRMED` **only** after Stripe confirms the payment through the webhook. Card data is never stored.

---

## Modules and endpoints

All routes are prefixed with `/api`. Requirement IDs refer to the official requirements sheet.

| Module | Main endpoints | Requirements |
|---|---|---|
| **Auth & users** | `auth/register`, `auth/login`, `auth/logout`, `auth/me`, `auth/change-password`, `users/me` (GET / PATCH / DELETE), `admin/users/:id/reset-password` | ACC-01, 04–09, 11, 12, 19, ACC-07a |
| **Administration** | `admin/moderators`, `admin/accounts` (+ suspend / reactivate), `admin/providers/:type/:id` (deactivate / reactivate), `admin/bookings`, `admin/reports`, `admin/content/:type/:id`, `admin/audit-logs` | ACC-13–17, GEN-07, GEN-09, GEN-10 |
| **Airlines & flights** | `airlines`, `airports`, `flights` (+ search, cabins, cancel), baggage and cancellation policies, flight bookings list, passenger export | FLT-01–17, FLT-29 |
| **Flight bookings** | `flight-bookings/hold`, `flight-bookings`, `flight-bookings/:id`, `:id/cancel`, `:id/e-ticket` | FLT-19–26 |
| **Hotels & rooms** | `hotels` (+ search), rooms, availability, blocked dates, policies, reservations | HTL-01–15, HTL-22 |
| **Hotel bookings** | `hotel-bookings`, `hotel-bookings/:id`, `:id/cancel` | HTL-16–21 |
| **Hotel reviews** | `hotel-bookings/:id/review`, `reviews/:id` (PATCH / DELETE), `hotels/:id/reviews` | HTL-23, HTL-24 |
| **Payments & refunds** | `bookings/:type/:id/policies`, `accept-policies`, `payments`, `payments/:id/retry`, `payments/webhook`, `refunds/:id` | PAY-01–03 |
| **Notifications** | in-app notifications for the logged-in user | GEN |
| **Itineraries** | `itineraries` (CRUD, days, reorder, activities, images, budgets, intercity costs, budget summary, public search/detail, clone, hotel / flight search) | ITN-01–28 |
| **Blog** | `posts`, comments, likes, images, `tags/:tag/posts`, `authors/:id`, `reports` | BLG-01–12, GEN-08, GEN-09 |

Optional itinerary bonuses implemented: PDF export (including intercity transport costs and attached booking references) and attaching confirmed bookings to itinerary days (ITN-27, ITN-28). Public itinerary pages show intercity costs and creator/original-author attribution.

### Key business rules
- Concurrency-safe flight seat holds and hotel room inventory (no overbooking or double booking); expired holds are released automatically.
- A booking is confirmed only after a verified Stripe payment; refunds follow the provider's cancellation policy.
- Ownership checks on every private resource (bookings, itineraries, posts, reviews); moderators can only manage their assigned airline or hotel.
- Server-side validation on every request and one consistent error format.
- Important admin actions are written to the audit log.

---

## Team

| Member | Responsibility |
|---|---|
| Ali Matar (team leader) | Shared foundation, administration, audit logs, reviews and merges |
| Kirolous Bassem Ekladious | Authentication and users, admin seed, hotel reviews, shared Atlas database |
| David Ramy | Airlines, airports, flights, flight search, reference data seed |
| Abdelrahman Hesham | Flight bookings, seat holds, e-tickets |
| Hamza Mohamed Ahmed Gomaa | Hotels, rooms, availability, hotel bookings |
| Hamza Hazem | Payments, refunds, policy acceptance, notifications |
| Ahmed Hany | Itineraries, budgets, exchange rates |
| Youssef Elkess | Blog, comments, likes, reports, image uploads |

## Git workflow
- `main`: stable milestone releases. `develop`: integration branch.
- Feature branches: `feature/<REQUIREMENT-ID>-<description>`, merged into `develop` through reviewed pull requests.
- Commit messages follow Conventional Commits, e.g. `feat(auth): implement registration (ACC-01)`.

## AI usage
AI tools were used during development and are documented in [`AI_PROMPTS.txt`](AI_PROMPTS.txt), as required by the course AI usage policy.
