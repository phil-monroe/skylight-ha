# Installation Guide

## Prerequisites

- Docker (with Compose plugin) on a machine accessible from your HA instance
- Home Assistant 2024.1.0 or later
- HACS installed in Home Assistant

---

## Part 1: skylight-bridge

### 1. Find your Skylight frame ID

Log into [app.ourskylight.com](https://app.ourskylight.com) and note the frame ID from the URL or browser network tab. It will be a numeric string.

### 2. Generate an API key

```bash
openssl rand -hex 32
```

Save this value — you'll need it for both the bridge and the HA integration.

### 3. Configure environment variables

```bash
cp skylight-bridge/.env.example .env
```

Edit `.env`:

```
SKYLIGHT_EMAIL=your@email.com
SKYLIGHT_PASSWORD=yourpassword
SKYLIGHT_FRAME_ID=12345
BRIDGE_API_KEY=<paste the key you generated>
PORT=3742
LOG_LEVEL=info
```

### 4. Start the bridge

```bash
docker compose up -d
```

Verify it's running:

```bash
curl http://localhost:3742/health
# {"status":"ok"}
```

Verify auth works (replace `YOUR_KEY`):

```bash
curl -H "X-API-Key: YOUR_KEY" http://localhost:3742/api/v1/chores
```

### 5. Open firewall (if needed)

If HA runs on a different machine, ensure port `3742` is accessible from the HA host. On most home networks with a single Docker host, this is not needed.

---

## Part 2: skylight-ha (Home Assistant integration)

### Option A: HACS (recommended)

1. In HACS, go to **Integrations** → ⋮ → **Custom repositories**
2. Add `https://github.com/phil-monroe/skylight-ha` with category **Integration**
3. Install **Skylight**
4. Restart Home Assistant

### Option B: Manual

1. Copy `custom_components/skylight/` to your HA `config/custom_components/skylight/`
2. Restart Home Assistant

### Configure the integration

1. Go to **Settings → Integrations → Add Integration**
2. Search for **Skylight**
3. Enter:
   - **Bridge URL**: `http://<docker-host-ip>:3742`  
     Example: `http://192.168.1.100:3742`
   - **API Key**: the `BRIDGE_API_KEY` value from your `.env`
   - **Poll interval**: seconds between chore refreshes (default: 300)
4. Click **Submit**

The integration validates connectivity before saving. If it fails, check:
- The bridge is running (`docker compose ps`)
- The URL and port are reachable from HA
- The API key matches exactly

---

## Entities created

After setup, HA creates:

| Entity | Description |
|--------|-------------|
| `todo.skylight_chores` | All household chores as a todo list |
| `sensor.skylight_<name>_chores` | Incomplete chore count per family member |

The sensor's `chores` attribute lists the titles of incomplete chores, useful in template sensors and dashboard cards.

---

## Services

### `skylight.upsert_chore`

Create or update a chore by title. Safe to call repeatedly — idempotent.

```yaml
service: skylight.upsert_chore
data:
  title: "Empty dishwasher"
  assignee_name: "Phil"       # optional
  completed: false            # optional, default false
  points: 5                   # optional, applied on create only
  due_date: "2026-06-01"      # optional, YYYY-MM-DD, applied on create only
```

**Behavior:**
- Chore found with matching title (and assignee if provided) → update `completed` state. No-op if already in the desired state.
- Chore not found → create it.
- Multiple chores with the same title + assignee → service call fails with a 409 error; resolve the duplicate in Skylight first.

### `skylight.get_family_members`

Returns the list of family members. Useful in scripts to discover assignee names.

```yaml
service: skylight.get_family_members
response_variable: members
```

---

## Automation examples

### Mark a chore complete when a sensor triggers

```yaml
automation:
  - alias: "Mark trash done when garage door closes at night"
    trigger:
      - platform: state
        entity_id: binary_sensor.garage_door
        to: "off"
    condition:
      - condition: time
        after: "20:00:00"
    action:
      - service: skylight.upsert_chore
        data:
          title: "Take out trash"
          assignee_name: "Phil"
          completed: true
```

### Reset a weekly chore

```yaml
automation:
  - alias: "Reset lawn mowing chore every Monday"
    trigger:
      - platform: time
        at: "06:00:00"
    condition:
      - condition: time
        weekday: [mon]
    action:
      - service: skylight.upsert_chore
        data:
          title: "Mow lawn"
          assignee_name: "Phil"
          completed: false
          points: 10
```

---

## Troubleshooting

| Symptom | Check |
|---------|-------|
| Integration fails to load | `docker compose logs skylight-bridge` for auth errors |
| Entities not updating | Verify poll interval; check HA logs for `UpdateFailed` |
| Upsert returns 404 | Confirm assignee name matches exactly (case-insensitive) a family member in Skylight |
| Upsert returns 409 | Duplicate chore titles for the same assignee — delete extras in Skylight |
| Bridge returns 401 to HA | API key mismatch between `.env` and HA config |
| Skylight auth fails in bridge | Check `SKYLIGHT_EMAIL`/`SKYLIGHT_PASSWORD`; Skylight added MFA? |

---

## Updating

### Bridge

```bash
docker compose pull   # if using a pre-built image
# or
docker compose build  # if building locally
docker compose up -d
```

### HA integration

Via HACS: check for updates and install. Then restart HA.
