from __future__ import annotations

import datetime
from typing import Any

from homeassistant.components.todo import (
    TodoItem,
    TodoItemStatus,
    TodoListEntity,
    TodoListEntityFeature,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import SkylightCoordinator


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    data = hass.data[DOMAIN][entry.entry_id]
    coordinator: SkylightCoordinator = data["coordinator"]
    async_add_entities([SkylightTodoList(coordinator, entry)])


class SkylightTodoList(CoordinatorEntity[SkylightCoordinator], TodoListEntity):
    _attr_has_entity_name = True
    _attr_name = "Chores"
    _attr_supported_features = (
        TodoListEntityFeature.CREATE_TODO_ITEM
        | TodoListEntityFeature.UPDATE_TODO_ITEM
        | TodoListEntityFeature.DELETE_TODO_ITEM
    )

    def __init__(self, coordinator: SkylightCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_chores"

    @property
    def todo_items(self) -> list[TodoItem]:
        chores = self.coordinator.data.get("chores", [])
        items = []
        for chore in chores:
            status = (
                TodoItemStatus.COMPLETE
                if chore.get("completed")
                else TodoItemStatus.NEEDS_ACTION
            )
            items.append(
                TodoItem(
                    uid=chore["id"],
                    summary=chore["title"],
                    status=status,
                    due=chore.get("due_date"),
                    description=chore.get("assignee_name") or "",
                )
            )
        return items

    async def async_create_todo_item(self, item: TodoItem) -> None:
        payload: dict[str, Any] = {"title": item.summary}
        if item.due:
            due = item.due
            if isinstance(due, (datetime.date, datetime.datetime)):
                payload["due_date"] = due.isoformat()[:10]
            else:
                payload["due_date"] = str(due)
        await self.coordinator.client.create_chore(payload)
        await self.coordinator.async_request_refresh()

    async def async_update_todo_item(self, item: TodoItem) -> None:
        completed = item.status == TodoItemStatus.COMPLETE
        await self.coordinator.client.update_chore(item.uid, {"completed": completed})
        await self.coordinator.async_request_refresh()

    async def async_delete_todo_item(self, uids: list[str]) -> None:
        for uid in uids:
            await self.coordinator.client.delete_chore(uid)
        await self.coordinator.async_request_refresh()
