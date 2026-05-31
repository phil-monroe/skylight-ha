"""Tests for SkylightCoordinator — data transformation logic."""
import pytest
from unittest.mock import AsyncMock, MagicMock

from homeassistant.helpers.update_coordinator import UpdateFailed


@pytest.fixture
def mock_entry():
    entry = MagicMock()
    entry.data = {"poll_interval": 30}
    entry.entry_id = "test-entry-id"
    return entry


@pytest.fixture
def mock_client():
    client = AsyncMock()
    client.get_chores.return_value = {
        "data": [
            {"id": "1", "title": "Dishes", "completed": False, "assignee_name": "Phil"},
            {"id": "2", "title": "Trash", "completed": True, "assignee_name": "Phil"},
            {"id": "3", "title": "Mow lawn", "completed": False, "assignee_name": "Alice"},
            # Unassigned chore — should not appear in member_chores
            {"id": "4", "title": "Vacuum", "completed": False, "assignee_name": None},
        ]
    }
    return client


async def test_coordinator_returns_all_chores(hass, mock_entry, mock_client):
    from custom_components.skylight.coordinator import SkylightCoordinator

    coordinator = SkylightCoordinator(hass, mock_entry, mock_client)
    data = await coordinator._async_update_data()

    assert len(data["chores"]) == 4


async def test_coordinator_groups_chores_by_member(hass, mock_entry, mock_client):
    from custom_components.skylight.coordinator import SkylightCoordinator

    coordinator = SkylightCoordinator(hass, mock_entry, mock_client)
    data = await coordinator._async_update_data()

    assert set(data["member_chores"].keys()) == {"Phil", "Alice"}
    assert len(data["member_chores"]["Phil"]) == 2
    assert len(data["member_chores"]["Alice"]) == 1


async def test_coordinator_excludes_unassigned_from_member_map(hass, mock_entry, mock_client):
    from custom_components.skylight.coordinator import SkylightCoordinator

    coordinator = SkylightCoordinator(hass, mock_entry, mock_client)
    data = await coordinator._async_update_data()

    assert None not in data["member_chores"]
    # "Vacuum" (unassigned) should not appear in any member's list
    all_titles = [c["title"] for chores in data["member_chores"].values() for c in chores]
    assert "Vacuum" not in all_titles


async def test_coordinator_raises_update_failed_on_client_error(hass, mock_entry):
    from custom_components.skylight.coordinator import SkylightCoordinator

    failing_client = AsyncMock()
    failing_client.get_chores.side_effect = Exception("connection refused")

    coordinator = SkylightCoordinator(hass, mock_entry, failing_client)
    with pytest.raises(UpdateFailed, match="connection refused"):
        await coordinator._async_update_data()
