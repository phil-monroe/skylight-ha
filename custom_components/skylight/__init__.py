from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .client import SkylightBridgeClient
from .const import CONF_API_KEY, CONF_BRIDGE_URL, DOMAIN
from .coordinator import SkylightCoordinator

PLATFORMS = ["todo", "sensor"]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    client = SkylightBridgeClient(
        base_url=entry.data[CONF_BRIDGE_URL],
        api_key=entry.data[CONF_API_KEY],
    )
    coordinator = SkylightCoordinator(hass, entry, client)
    await coordinator.async_config_entry_first_refresh()

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = {
        "coordinator": coordinator,
        "client": client,
    }

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    from .services import async_register_services

    async_register_services(hass)

    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        hass.data[DOMAIN].pop(entry.entry_id)
    return unload_ok
