from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import HomeAssistantError

from .const import DOMAIN

SERVICE_UPSERT_CHORE = "upsert_chore"
SERVICE_GET_FAMILY_MEMBERS = "get_family_members"

UPSERT_CHORE_SCHEMA = vol.Schema(
    {
        vol.Required("title"): str,
        vol.Optional("assignee_name"): str,
        vol.Optional("completed"): bool,
        vol.Optional("points"): int,
        vol.Optional("due_date"): str,
    }
)


def async_register_services(hass: HomeAssistant) -> None:
    if hass.services.has_service(DOMAIN, SERVICE_UPSERT_CHORE):
        return

    def _get_entry_data() -> dict[str, Any]:
        entries = hass.config_entries.async_entries(DOMAIN)
        if not entries:
            raise HomeAssistantError("No Skylight integration configured")
        return hass.data[DOMAIN][entries[0].entry_id]

    async def handle_upsert_chore(call: ServiceCall) -> ServiceResponse:
        entry_data = _get_entry_data()
        try:
            result = await entry_data["client"].upsert_chore(dict(call.data))
        except Exception as err:
            raise HomeAssistantError(f"Skylight upsert failed: {err}") from err
        await entry_data["coordinator"].async_request_refresh()
        return result

    async def handle_get_family_members(call: ServiceCall) -> ServiceResponse:
        entry_data = _get_entry_data()
        try:
            return await entry_data["client"].get_family_members()
        except Exception as err:
            raise HomeAssistantError(f"Skylight request failed: {err}") from err

    hass.services.async_register(
        DOMAIN,
        SERVICE_UPSERT_CHORE,
        handle_upsert_chore,
        schema=UPSERT_CHORE_SCHEMA,
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN,
        SERVICE_GET_FAMILY_MEMBERS,
        handle_get_family_members,
        supports_response=SupportsResponse.OPTIONAL,
    )
