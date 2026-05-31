"""Tests for the Skylight config flow."""
import pytest
from unittest.mock import AsyncMock, patch

from homeassistant import config_entries

from custom_components.skylight.const import DOMAIN


async def test_config_flow_shows_user_form(hass):
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] == "form"
    assert result["step_id"] == "user"
    assert not result.get("errors")


async def test_config_flow_creates_entry_on_success(hass):
    with patch(
        "custom_components.skylight.config_flow.SkylightBridgeClient.health",
        new_callable=AsyncMock,
        return_value=True,
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN, context={"source": config_entries.SOURCE_USER}
        )
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"],
            {
                "bridge_url": "http://192.168.1.100:3742",
                "api_key": "test-secret",
                "poll_interval": 300,
            },
        )

    assert result["type"] == "create_entry"
    assert result["title"] == "Skylight"
    assert result["data"]["bridge_url"] == "http://192.168.1.100:3742"
    assert result["data"]["api_key"] == "test-secret"
    assert result["data"]["poll_interval"] == 300


async def test_config_flow_shows_error_on_connection_failure(hass):
    with patch(
        "custom_components.skylight.config_flow.SkylightBridgeClient.health",
        new_callable=AsyncMock,
        return_value=False,
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN, context={"source": config_entries.SOURCE_USER}
        )
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"],
            {
                "bridge_url": "http://192.168.1.100:3742",
                "api_key": "wrong-key",
                "poll_interval": 300,
            },
        )

    assert result["type"] == "form"
    assert result["errors"]["base"] == "cannot_connect"


async def test_config_flow_rejects_duplicate_entry(hass):
    """Second init attempt aborts because unique_id is already taken."""
    with patch(
        "custom_components.skylight.config_flow.SkylightBridgeClient.health",
        new_callable=AsyncMock,
        return_value=True,
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN, context={"source": config_entries.SOURCE_USER}
        )
        await hass.config_entries.flow.async_configure(
            result["flow_id"],
            {"bridge_url": "http://192.168.1.1:3742", "api_key": "k1", "poll_interval": 300},
        )

        # Second attempt should abort
        result2 = await hass.config_entries.flow.async_init(
            DOMAIN, context={"source": config_entries.SOURCE_USER}
        )

    assert result2["type"] == "abort"
    assert result2["reason"] == "already_configured"
