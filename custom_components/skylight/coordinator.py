from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .client import SkylightBridgeClient
from .const import CONF_POLL_INTERVAL, DEFAULT_POLL_INTERVAL

_LOGGER = logging.getLogger(__name__)


class SkylightCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    def __init__(
        self,
        hass: HomeAssistant,
        entry: ConfigEntry,
        client: SkylightBridgeClient,
    ) -> None:
        self.client = client
        super().__init__(
            hass,
            _LOGGER,
            name="Skylight",
            update_interval=timedelta(
                seconds=entry.data.get(CONF_POLL_INTERVAL, DEFAULT_POLL_INTERVAL)
            ),
        )

    async def _async_update_data(self) -> dict[str, Any]:
        try:
            response = await self.client.get_chores()
            chores: list[dict[str, Any]] = response.get("data", [])

            member_chores: dict[str, list[dict[str, Any]]] = {}
            for chore in chores:
                name = chore.get("assignee_name")
                if name:
                    member_chores.setdefault(name, []).append(chore)

            return {"chores": chores, "member_chores": member_chores}
        except Exception as err:
            raise UpdateFailed(f"Error fetching Skylight data: {err}") from err
