"""Regenerate the README screenshots from the live site (or a local server).

    pip install playwright && playwright install chromium
    python docs/capture.py https://evolving-cooperation.pages.dev
"""
import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000").rstrip("/")
OUT = Path(__file__).parent


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={"width": 1280, "height": 1000}, device_scale_factor=1.5)
        await page.goto(f"{BASE}/?preset=pavlov-vs-tft&steps=200")
        await page.wait_for_timeout(500)
        box = await page.locator(".stage").bounding_box()
        await page.screenshot(
            path=OUT / "screenshot.png",
            clip={"x": 0, "y": 0, "width": 1280, "height": box["y"] + box["height"] + 24},
        )
        await browser.close()
    print("wrote", OUT / "screenshot.png")


asyncio.run(main())
