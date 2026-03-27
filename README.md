# Movie Memory

## Project Overview
Movie Memory is a full-stack web application designed to let users authenticate via Google OAuth, specify their favorite movie during an onboarding flow, and generate trivia about that movie using the OpenAI API.

The application also includes an optional extension that allows users to manage a small collection of movies via a cinematic poster grid interface, building upon the core engineering requirements.

## Screenshots

### Dashboard
![Dashboard](./DashBoard.png)

### Onboarding
![Onboarding](./Onboarding.png)

## Tech Stack
- **Framework:** Next.js (App Router)
- **Frontend:** React + TailwindCSS
- **Language:** TypeScript
- **Database ORM:** Prisma
- **Database:** PostgreSQL
- **Authentication:** NextAuth (Google OAuth)
- **External APIs:** OpenAI API, iTunes/OMDb API

## Core Features (Base Implementation)
- **Authentication:** Secure Google OAuth login via NextAuth.
- **Onboarding Pipeline:** First-time user onboarding to collect their favorite movie.
- **Input Validation:** Server-side validation enforcing string trims and length limits (2–100 characters).
- **Dashboard UI:** Displays the user's name, email, profile photo, and favorite movie tracking.
- **Session Management:** Secure logout functionality.
- **Fact Generation:** Uses the OpenAI API to generate fun facts about the user's favorite movie.
- **Persistence:** Generated facts are securely stored as historical records in the PostgreSQL database.

## Variant A — Backend Caching & Correctness

### Variant Selection Rationale
Variant A was chosen to demonstrate backend correctness, concurrency reasoning, and safe external API integration. The caching window and atomic locking mechanisms provided an opportunity to showcase system reliability tradeoffs under concurrent user interactions.

### Enforcement Specifics
The application enforces strict backend correctness for fact generation:
- **Cache Window:** Implements a 60-second cache window to prevent over-fetching from the OpenAI API for the same movie.
- **Concurrency Control:** Utilizes database-level atomic updates (`generationLock`) to prevent race conditions during multiple concurrent requests.
- **Failure Handling:** Implements fallback logic to return the most recent cached fact if the OpenAI API fails or times out.
- **Authorization Enforcement:** Ensures users can only request, generate, or delete records belonging specifically to their authenticated account.

## Optional Extension
After fulfilling the base requirements, the following UI and functional enhancements were added:
- **Movie Collection:** Users can build and manage a collection of multiple favorite movies.
- **Poster Rendering:** Asynchronous artwork fetching from public APIs (iTunes primary, OMDb fallback).
- **Cinematic Dashboard:** A custom grid UI to manage the movie collection.
- **Requirement Alignment:** The system explicitly designates the first recorded movie as the "Primary Favorite" to ensure the original requirements remain fully uncompromised.

## Architecture Overview
**High-Level Flow:**
`User → NextAuth → Onboarding → Database → Dashboard → Fact API → OpenAI → Cache → Response`

### Request Flow Example
1. User clicks Generate Fact
2. Server checks latest fact timestamp
3. If `< 60s` → return cached response
4. Else → acquire `generationLock`
5. Call OpenAI → store fact → release lock
6. Return response

### Data Modeling Decisions
- `User`: Stores authentication data and a reference to the strict `primaryFavoriteMovieId`.
- `Movie`: Represents a tracked movie, storing the title, poster URL, a foreign key to `User`, and the `generationLock` boolean used for application-layer concurrency control.
- `Fact`: Immutable historical records of generated facts. Bound by a composite index on `(userId, movieId, createdAt)` to optimize the retrieval of the most recent cached fact during concurrent lock checks.

## Project Structure
- `/app` — Next.js App Router pages and API routes
- `/components` — Reusable React UI components
- `/lib` — Configurations and shared clients (Auth, Prisma, OpenAI)
- `/prisma` — Database schema and migrations

## Setup Instructions

1. Clone the repo
   ```bash
   git clone <your-repo-url>
   ```

2. Install dependencies
   ```bash
   npm install
   ```

3. Setup environment variables
   ```bash
   cp .env.example .env
   ```

4. Run database migrations
   ```bash
   npx prisma migrate dev
   ```

5. Start the app
   ```bash
   npm run dev
   ```

## Environment Variables

- `DATABASE_URL=`
- `GOOGLE_CLIENT_ID=`
- `GOOGLE_CLIENT_SECRET=`
- `NEXTAUTH_SECRET=`
- `NEXTAUTH_URL=`
- `OPENAI_API_KEY=`

## Deployment
Local only (not currently deployed).

## Testing
Minimal backend API tests are implemented to ensure system resilience, specifically covering:
- **Cache Window Correctness:** Verifying that rapid sequential requests successfully return cached data rather than triggering new OpenAI completions.
- **Authorization Enforcement:** Ensuring endpoints correctly reject unauthorized requests and cross-user data access attempts.

## Tradeoffs
- **Concurrency Strategy:** Relied on database locking (`generationLock` on the `Movie` model) instead of an external store like Redis. This simplifies infrastructure requirements for evaluating the take-home, at the cost of potential database contention at massive scale.
- **Poster Accuracy:** The application relies on heuristic string matching against the iTunes and OMDb APIs. Imperfect title matches can occasionally return incorrect artwork or fallback to gradient initials.
- **Primary Favorite Constraint:** To strictly satisfy the original take-home requirements without creating arbitrary state discrepancies, changing the designated "Primary Favorite" movie is currently deferred.

## What I'd Improve With 2 More Hours
- **Distributed Locking:** Introduce Redis-based distributed locking to reduce database write load.
- **Background Generation:** Add a background job queue for fact generation to improve immediate API payload response speeds.
- **Metadata Provider:** Improve poster accuracy and metadata retrieval using TMDB.
- **Editable Primary Favorite:** Add inline primary favorite switching directly within the dashboard grid.

## AI Usage Note
AI tools were used for scaffolding and UI iteration. All architectural decisions and concurrency mechanisms were fully implemented and understood independently.
