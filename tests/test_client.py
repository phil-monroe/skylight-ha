"""Tests for SkylightBridgeClient — no HA framework required."""
import pytest
import httpx
import respx

from custom_components.skylight.client import SkylightBridgeClient

BASE_URL = "http://bridge:3742"
API_KEY = "test-secret"


@pytest.fixture
def client():
    return SkylightBridgeClient(BASE_URL, API_KEY)


# ---------------------------------------------------------------------------
# health()
# ---------------------------------------------------------------------------


async def test_health_returns_true_on_200(client):
    with respx.mock:
        respx.get(f"{BASE_URL}/health").mock(
            return_value=httpx.Response(200, json={"status": "ok"})
        )
        assert await client.health() is True


async def test_health_returns_false_on_non_200(client):
    with respx.mock:
        respx.get(f"{BASE_URL}/health").mock(return_value=httpx.Response(503))
        assert await client.health() is False


async def test_health_returns_false_on_connection_error(client):
    with respx.mock:
        respx.get(f"{BASE_URL}/health").mock(
            side_effect=httpx.ConnectError("connection refused")
        )
        assert await client.health() is False


# ---------------------------------------------------------------------------
# get_chores()
# ---------------------------------------------------------------------------


async def test_get_chores_returns_parsed_json(client):
    payload = {"data": [{"id": "1", "title": "Dishes", "completed": False}]}
    with respx.mock:
        respx.get(f"{BASE_URL}/api/v1/chores").mock(
            return_value=httpx.Response(200, json=payload)
        )
        result = await client.get_chores()
    assert result == payload


async def test_get_chores_sends_api_key_header(client):
    with respx.mock:
        route = respx.get(f"{BASE_URL}/api/v1/chores").mock(
            return_value=httpx.Response(200, json={"data": []})
        )
        await client.get_chores()
    assert route.calls[0].request.headers["x-api-key"] == API_KEY


# ---------------------------------------------------------------------------
# create_chore()
# ---------------------------------------------------------------------------


async def test_create_chore_returns_201_data(client):
    payload = {"title": "Dishes"}
    response_data = {"data": {"id": "new-1", "title": "Dishes", "completed": False}}
    with respx.mock:
        respx.post(f"{BASE_URL}/api/v1/chores").mock(
            return_value=httpx.Response(201, json=response_data)
        )
        result = await client.create_chore(payload)
    assert result == response_data


# ---------------------------------------------------------------------------
# upsert_chore()
# ---------------------------------------------------------------------------


async def test_upsert_chore_sends_patch_to_by_name(client):
    payload = {"title": "Dishes", "assignee_name": "Phil", "completed": True}
    response_data = {"data": {"id": "1"}, "action": "updated"}
    with respx.mock:
        route = respx.patch(f"{BASE_URL}/api/v1/chores/by-name").mock(
            return_value=httpx.Response(200, json=response_data)
        )
        result = await client.upsert_chore(payload)
    assert result == response_data
    import json
    sent = json.loads(route.calls[0].request.content)
    assert sent["title"] == "Dishes"


# ---------------------------------------------------------------------------
# update_chore()
# ---------------------------------------------------------------------------


async def test_update_chore_patches_by_id(client):
    response_data = {"data": {"id": "abc"}}
    with respx.mock:
        route = respx.patch(f"{BASE_URL}/api/v1/chores/abc").mock(
            return_value=httpx.Response(200, json=response_data)
        )
        result = await client.update_chore("abc", {"completed": True})
    assert result == response_data
    import json
    assert json.loads(route.calls[0].request.content) == {"completed": True}


# ---------------------------------------------------------------------------
# delete_chore()
# ---------------------------------------------------------------------------


async def test_delete_chore_sends_delete_request(client):
    with respx.mock:
        route = respx.delete(f"{BASE_URL}/api/v1/chores/abc-123").mock(
            return_value=httpx.Response(204)
        )
        await client.delete_chore("abc-123")  # should not raise
    assert route.called


# ---------------------------------------------------------------------------
# get_family_members()
# ---------------------------------------------------------------------------


async def test_get_family_members_returns_data(client):
    payload = {"data": [{"id": "u1", "name": "Phil"}]}
    with respx.mock:
        respx.get(f"{BASE_URL}/api/v1/family-members").mock(
            return_value=httpx.Response(200, json=payload)
        )
        result = await client.get_family_members()
    assert result == payload
