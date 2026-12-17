"""Local visual-check fixture: real API pipeline, demo adapter delayed by 5 seconds.

Run: .venv/bin/python -m uvicorn scripts.slow_preview:app --host 127.0.0.1 --port 8089
Never used by the normal app startup.
"""
import asyncio
from app.api import create_app
from app.llm import DemoAdapter
from app.review import ReviewService


class SlowDemo(DemoAdapter):
    async def generate(self, diff):
        await asyncio.sleep(5)
        return await super().generate(diff)


app = create_app(service=ReviewService(adapter=SlowDemo()))
