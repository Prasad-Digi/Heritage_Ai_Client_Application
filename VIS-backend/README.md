# Node Express Multitenant (CommonJS, Express 5, Node 20)

- CommonJS `require()` style (matches original boilerplate feel)
- `.env` supported via **dotenv**
- Multi-tenant via `orgId` on every model
- Integer `_id` via `mongoose-sequence` (plugin applied after paginate)
- APIs: Auth/Users, Cameras, Incidents, Compliance (Rules & Violations), Roles, Audit Logs, Dashboard, Global Search
- Permission-aware auth middleware using `Role.permissions`

## Run
```bash
cp .env.example .env
npm i
npm run dev
# http://localhost:3000/v1
```
