# Paint Store System

Full-stack web application for managing a paint store.

## Tech Stack

- **Database:** PostgreSQL hosted on [Neon](https://neon.tech/) (managed locally with Beekeeper Studio)
- **Backend:** Node.js, Express, [Prisma ORM](https://www.prisma.io/) — deployed on [Render](https://render.com/)
- **Frontend:** React, Vite, Tailwind CSS — deployed on [Netlify](https://www.netlify.com/)
- **API Testing:** Postman

## Project Structure

```text
paint-store-system/
├── backend/                # Express + Prisma REST API (Render root directory)
│   ├── prisma/             # Prisma schema, migrations, and seed scripts
│   ├── src/
│   │   ├── config/         # Database client and environment configuration
│   │   ├── controllers/    # HTTP request/response handlers
│   │   ├── middlewares/    # Auth, validation, and error handling
│   │   ├── routes/         # API route definitions
│   │   ├── services/       # Business logic
│   │   └── utils/          # Reusable helpers
│   └── .env.example        # Backend environment variable template
├── frontend/               # React + Vite + Tailwind app (Netlify base directory)
│   ├── public/             # Static assets
│   ├── src/
│   │   ├── assets/         # Images, icons, and global styles
│   │   ├── components/     # Reusable UI components
│   │   ├── context/        # React Context / global state
│   │   ├── hooks/          # Custom React hooks
│   │   ├── pages/          # Page views
│   │   ├── services/       # API client modules
│   │   └── utils/          # Frontend helpers and formatters
│   └── .env.example        # Frontend environment variable template
├── database/
│   ├── scripts/            # SQL scripts / Beekeeper exports
│   └── diagrams/           # ER diagrams and database documentation
├── docs/
│   └── postman/            # Exported Postman collections for API testing
├── .gitignore
└── README.md
```

## Getting Started

1. **Environment variables:**
   - Copy `backend/.env.example` to `backend/.env` and set your Neon `DATABASE_URL`.
   - Copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_URL`.
2. **Backend:** Initialize and run inside `backend/`.
3. **Frontend:** Initialize and run inside `frontend/`.

## Deployment Notes

- **Render (Backend):** Set **Root Directory** to `backend` and configure `DATABASE_URL` and `CLIENT_URL` in Render's Environment Variables.
- **Netlify (Frontend):** Set **Base directory** to `frontend`, **Build command** to `npm run build`, **Publish directory** to `dist`, and configure `VITE_API_URL` in Netlify's Environment Variables.
