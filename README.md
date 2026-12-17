# RiffRecords

An online vinyl store for heavy and alternative records. React + TypeScript storefront and admin console apps talk to an ASP.NET Core Web API built with Clean Architecture.

## Stack

| Part | Tech |
|---|---|
| API | .NET 10, ASP.NET Core Web API, EF Core, SQL Server |
| Auth | JWT bearer tokens, `Admin` role, ASP.NET Core Identity password hasher (PBKDF2) |
| Frontend | React 19, TypeScript, Vite, React Router (`RiffRecordsUI` storefront + `RiffRecordsAdmin` console) |
| Dev setup | Docker Compose: SQL Server 2022 + API + nginx SPA containers for storefront & admin |

## Repository layout

```
RiffRecords/
├── RiffRecordsBackend/
│   ├── src/
│   │   ├── RiffRecords.Domain/          entities and business rules (Band, Vinyl, Track, User, ...)
│   │   ├── RiffRecords.Application/     services, DTOs, repository interfaces
│   │   ├── RiffRecords.Infrastructure/  EF Core, repositories, migrations, catalog seed
│   │   └── RiffRecords.Api/             controllers, JWT, Program.cs, RiffRecords.Api.http
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── .env.example
├── RiffRecordsUI/                       React + TypeScript storefront (home, shop, band details, bio, cart, checkout, orders)
└── RiffRecordsAdmin/                    React + TypeScript admin console (overview, orders, bands, vinyls, tracks)
```

Dependencies point inward: Domain has no dependencies, Application depends on Domain, Infrastructure implements Application's interfaces, and the API wires everything together. Repositories only stage changes; `IUnitOfWork.SaveChangesAsync` is the single commit point.

## Running with Docker (recommended)

From `RiffRecordsBackend/`:

```bash
cp .env.example .env      # then fill in the values
docker compose up -d --build
```

`.env` is gitignored and needs these values:

| Variable | What it is |
|---|---|
| `MSSQL_SA_PASSWORD` | SQL Server `sa` password (8+ chars, 3 of upper/lower/digit/symbol, no `;`) |
| `JWT_SIGNING_KEY` | Base64 of 32 random bytes. PowerShell: `[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))` |
| `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` | The admin account created on startup |

On startup the API applies migrations, seeds the catalog (6 bands, 18 albums with full tracklists) and creates the admin user if it doesn't exist.

| Service | URL |
|---|---|
| Storefront | http://localhost:5500 |
| Admin Console | http://localhost:5501 |
| API | http://localhost:5298 |
| Swagger UI | http://localhost:5298/swagger |

To start over with a fresh database: `docker compose down -v`, then `docker compose up -d --build`.

## Running locally without Docker

The default connection string uses LocalDB (`(localdb)\MSSQLLocalDB`, database `RiffRecordsDB`). Secrets go in user-secrets, never in `appsettings.json`:

```bash
cd RiffRecordsBackend/src/RiffRecords.Api
dotnet user-secrets set "Jwt:SigningKey" "<base64 32 bytes>"
dotnet user-secrets set "AdminSeed:Email" "<admin email>"
dotnet user-secrets set "AdminSeed:Username" "<admin username>"
dotnet user-secrets set "AdminSeed:Password" "<admin password>"
```

Create the database and run the API:

```bash
cd RiffRecordsBackend
dotnet ef database update --project src/RiffRecords.Infrastructure --startup-project src/RiffRecords.Api
dotnet run --project src/RiffRecords.Api --launch-profile http
```

The catalog is seeded automatically in Development. Run the React frontends locally on ports 5500 and 5501 (CORS allows `http://localhost:5500`, `http://127.0.0.1:5500`, `http://localhost:5501`, and `http://127.0.0.1:5501`):

```bash
cd RiffRecordsUI && npm install && npm run dev       # http://localhost:5500
cd RiffRecordsAdmin && npm install && npm run dev    # http://localhost:5501
```

The API base URL defaults to `http://localhost:5298` and can be overridden with `VITE_API_BASE_URL` (and `VITE_STOREFRONT_URL` for admin) in `src/api/endpoints.ts`.

`RiffRecords.Api.http` contains requests for every endpoint. It reads the admin credentials from user-secrets through `http-client.env.json`, so pick the `dev` environment in Visual Studio.

## API

| Method | Route | Access |
|---|---|---|
| GET | `/api/bands` | Public |
| GET | `/api/bands/{id}` | Public (bio, achievements, vinyls with tracklists) |
| POST | `/api/bands` | Admin |
| PUT | `/api/bands/{id}` | Admin |
| DELETE | `/api/bands/{id}` | Admin |
| GET | `/api/vinyls` | Public |
| GET | `/api/vinyls/{id}` | Public |
| POST | `/api/vinyls` | Admin |
| POST | `/api/vinyls/{id}/increase-stock` | Admin |
| POST | `/api/users/register` | Public |
| POST | `/api/users/login` | Public (returns a JWT) |
| GET | `/api/users/me` | Logged in |
| GET | `/api/wishlist` | Logged in |
| POST | `/api/wishlist` | Logged in |
| DELETE | `/api/wishlist/{id}` | Logged in |

Send the token as `Authorization: Bearer <token>`. Duplicates (an email already registered, an existing band name, an already wishlisted vinyl) return `409 Conflict` as RFC 9457 `ProblemDetails`.

## Storefront

Home shows featured bands. Shop lists every band with its starting price. The band page shows the band's vinyls; clicking a vinyl opens an album section with label, runtime, description and the full tracklist, with the album's most famous track highlighted. The band bio page has the history, achievements, discography and famous tracks. The cart lives in `localStorage`.

## Roadmap

1. ~~Vinyl details: tracklists, label, runtime, famous track~~ ✅
2. Orders and checkout: login required, pay on delivery, shipping details at checkout, status Placed → InTransit → Delivered (or Cancelled), stock protected against overselling
3. Route cleanup: plural routes, `{id:int}` constraints everywhere
4. Admin panel as a separate app: orders, catalog editing, users
