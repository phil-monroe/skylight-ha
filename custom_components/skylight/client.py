from __future__ import annotations

from typing import Any

import httpx


class SkylightBridgeClient:
    def __init__(self, base_url: str, api_key: str) -> None:
        self._base = base_url.rstrip("/")
        self._headers = {"X-API-Key": api_key}

    async def health(self) -> bool:
        try:
            async with httpx.AsyncClient() as client:
                r = await client.get(f"{self._base}/health", timeout=5)
                return r.status_code == 200
        except Exception:
            return False

    async def get_chores(self) -> dict[str, Any]:
        async with httpx.AsyncClient() as client:
            r = await client.get(
                f"{self._base}/api/v1/chores",
                headers=self._headers,
                timeout=10,
            )
            r.raise_for_status()
            return r.json()

    async def create_chore(self, payload: dict[str, Any]) -> dict[str, Any]:
        async with httpx.AsyncClient() as client:
            r = await client.post(
                f"{self._base}/api/v1/chores",
                json=payload,
                headers=self._headers,
                timeout=10,
            )
            r.raise_for_status()
            return r.json()

    async def upsert_chore(self, payload: dict[str, Any]) -> dict[str, Any]:
        async with httpx.AsyncClient() as client:
            r = await client.patch(
                f"{self._base}/api/v1/chores/by-name",
                json=payload,
                headers=self._headers,
                timeout=10,
            )
            r.raise_for_status()
            return r.json()

    async def update_chore(self, chore_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        async with httpx.AsyncClient() as client:
            r = await client.patch(
                f"{self._base}/api/v1/chores/{chore_id}",
                json=payload,
                headers=self._headers,
                timeout=10,
            )
            r.raise_for_status()
            return r.json()

    async def delete_chore(self, chore_id: str) -> None:
        async with httpx.AsyncClient() as client:
            r = await client.delete(
                f"{self._base}/api/v1/chores/{chore_id}",
                headers=self._headers,
                timeout=10,
            )
            r.raise_for_status()

    async def get_family_members(self) -> dict[str, Any]:
        async with httpx.AsyncClient() as client:
            r = await client.get(
                f"{self._base}/api/v1/family-members",
                headers=self._headers,
                timeout=10,
            )
            r.raise_for_status()
            return r.json()
