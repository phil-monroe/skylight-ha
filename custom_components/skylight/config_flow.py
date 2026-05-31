from __future__ import annotations

import voluptuous as vol
from homeassistant import config_entries
from homeassistant.data_entry_flow import FlowResult

from .client import SkylightBridgeClient
from .const import (
    CONF_API_KEY,
    CONF_BRIDGE_URL,
    CONF_POLL_INTERVAL,
    DEFAULT_POLL_INTERVAL,
    DOMAIN,
)


class SkylightConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict | None = None) -> FlowResult:
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()

        errors: dict[str, str] = {}

        if user_input is not None:
            client = SkylightBridgeClient(
                base_url=user_input[CONF_BRIDGE_URL],
                api_key=user_input[CONF_API_KEY],
            )
            if await client.health():
                return self.async_create_entry(title="Skylight", data=user_input)
            errors["base"] = "cannot_connect"

        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_BRIDGE_URL): str,
                    vol.Required(CONF_API_KEY): str,
                    vol.Optional(CONF_POLL_INTERVAL, default=DEFAULT_POLL_INTERVAL): int,
                }
            ),
            errors=errors,
        )
