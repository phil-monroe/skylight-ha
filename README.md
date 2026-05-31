# skylight-ha

Home Assistant integration for [Skylight](https://ourskylight.com) chore management, implemented as a two-package system.

## Architecture

```
Home Assistant
  └── skylight-ha (custom integration via HACS)
        └── HTTP + API key ──► skylight-bridge (Docker)
                                    └── HTTPS ──► app.ourskylight.com
```

Skylight credentials live only in the bridge. HA holds only the bridge URL and a locally-generated API key — safe to export or share HA config without leaking Skylight credentials.

## Packages

### `skylight-bridge`

A Fastify REST API (Node.js 20, TypeScript) that authenticates with Skylight and exposes a minimal chore API. Runs as a Docker container on your LAN.

**Key endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Unauthenticated liveness check |
| `GET` | `/api/v1/chores` | List all chores |
| `POST` | `/api/v1/chores` | Create a chore |
| `PATCH` | `/api/v1/chores/by-name` | Upsert chore by title + assignee name |
| `PATCH` | `/api/v1/chores/:id` | Update chore by ID |
| `DELETE` | `/api/v1/chores/:id` | Delete chore |
| `GET` | `/api/v1/family-members` | List family members |

All routes except `/health` require `X-API-Key: <key>` header.

### `skylight-ha` (custom component)

A HACS-compatible HA integration that:

- Runs a `DataUpdateCoordinator` polling chores every 5 minutes (configurable)
- Exposes a `todo` entity with the full chore list (create/update/delete via the todo UI)
- Exposes per-member `sensor` entities with incomplete chore counts
- Registers `skylight.upsert_chore` and `skylight.get_family_members` services for automations

## Quick start

See [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md) for full setup instructions.

```bash
# 1. Generate an API key
openssl rand -hex 32

# 2. Configure and start the bridge
cp skylight-bridge/.env.example .env
# edit .env with your credentials and generated key
docker compose up -d

# 3. In Home Assistant: Settings → Integrations → Add → Skylight
#    Enter bridge URL (e.g. http://192.168.1.100:3742) and API key
```

## Automation example

```yaml
automation:
  - alias: "Assign trash chore on Friday"
    trigger:
      - platform: time
        at: "07:00:00"
    condition:
      - condition: time
        weekday: [fri]
    action:
      - service: skylight.upsert_chore
        data:
          title: "Take out trash"
          assignee_name: "Phil"
          completed: false
```

## Known limitations / open questions

- `PATCH /chores/:id` endpoint shape was not HAR-verified before implementation. If updates fail, inspect bridge logs for the Skylight API error and open an issue.
- Recurring chore IDs are composite strings (e.g. `55780859-2025-12-29-0600`). The bridge passes them through verbatim to Skylight's PATCH/DELETE endpoints.
- The `/api/v3/frames/{frameId}/profiles` Skylight endpoint is assumed for family member lookup. If this returns 404, check bridge logs and open an issue with a HAR capture.

## License

MIT
