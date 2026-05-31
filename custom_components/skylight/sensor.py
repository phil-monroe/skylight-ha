from __future__ import annotations

from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import SkylightCoordinator


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    data = hass.data[DOMAIN][entry.entry_id]
    coordinator: SkylightCoordinator = data["coordinator"]
    known: set[str] = set()

    @callback
    def _on_update() -> None:
        member_chores = coordinator.data.get("member_chores", {})
        new = set(member_chores) - known
        if new:
            known.update(new)
            async_add_entities(
                [SkylightMemberSensor(coordinator, entry, name) for name in new]
            )

    entry.async_on_unload(coordinator.async_add_listener(_on_update))
    _on_update()


class SkylightMemberSensor(CoordinatorEntity[SkylightCoordinator], SensorEntity):
    _attr_has_entity_name = True
    _attr_native_unit_of_measurement = "chores"
    _attr_icon = "mdi:checkbox-marked-circle-outline"

    def __init__(
        self, coordinator: SkylightCoordinator, entry: ConfigEntry, member: str
    ) -> None:
        super().__init__(coordinator)
        self._member = member
        safe = member.lower().replace(" ", "_")
        self._attr_unique_id = f"{entry.entry_id}_{safe}_chores"
        self._attr_name = f"{member} Chores"

    @property
    def native_value(self) -> int:
        chores = self.coordinator.data.get("member_chores", {}).get(self._member, [])
        return sum(1 for c in chores if not c.get("completed"))

    @property
    def extra_state_attributes(self) -> dict:
        chores = self.coordinator.data.get("member_chores", {}).get(self._member, [])
        return {"chores": [c["title"] for c in chores if not c.get("completed")]}
