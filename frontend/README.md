# SupportIQ frontend

Vite + React 19 + Tailwind 3 + React Router 7 + axios + Recharts.

```bash
cp .env.example .env   # optional; defaults work with the backend on :5000
npm install
npm run dev            # http://localhost:5173, /api proxied to the backend
```

## Structure

- `tailwind.config.js` holds the design system (Modern Focus light theme and Nocturne dark theme) as CSS variables. Use the token classes (`bg-surface-container-lowest`, `text-on-surface-variant`, `shadow-card`, `font-label-md text-label-md`, ...) rather than raw colours, and both themes work.
- `src/lib/api.js` is the axios client. The access token is kept in memory only. The refresh token is an httpOnly cookie that the backend sets at login. A 401 triggers one silent refresh and then retries the request.
- `src/auth/` contains the session context (`useAuth`) and the route guards (`RequireAuth`, `RequireRole`).
- `src/config/navigation.js` defines the sidebar items and which roles can see them. Agents don't get Analytics or Reports.
- `src/components/layout/` is the app shell: sidebar, top bar, and the night-shift toggle.
