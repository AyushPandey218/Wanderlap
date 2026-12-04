"""Render the Wanderlap mark into Android launcher icons and splash images.

Usage (from the project root, needs Python Playwright + Chromium):
    python scripts/make-android-assets.py
Writes into android/app/src/main/res/. The mark itself lives in src/ui/Logo.jsx.
"""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

RES = Path(__file__).resolve().parent.parent / "android/app/src/main/res"
BG_TOP, BG_BOTTOM = "#1b3a66", "#070c18"
SPLASH_BG = "#05070b"

MARK = """
<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" style="overflow:visible">
  <path d="M16 30 L32 70 L50 42 L68 70 L84 30" fill="none" stroke="#5ab0ff" stroke-opacity="0.35" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 30 L32 70 L50 42 L68 70 L84 30" fill="none" stroke="#bfe6ff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="16" cy="30" r="5.5" fill="#070c18" stroke="#9fd8ff" stroke-width="3"/>
  <circle cx="84" cy="30" r="13" fill="#9fd8ff" fill-opacity="0.4"/>
  <circle cx="84" cy="30" r="6.5" fill="#eef8ff"/>
</svg>"""


def page(w, h, body, bg="transparent"):
    return f"""<!doctype html><html><body style="margin:0;width:{w}px;height:{h}px;background:{bg};
    display:flex;align-items:center;justify-content:center;overflow:hidden;font-family:Inter,system-ui,sans-serif">{body}</body></html>"""


async def shot(browser, path, w, h, html, transparent=True):
    pg = await browser.new_page(viewport={"width": w, "height": h})
    await pg.set_content(html)
    path.parent.mkdir(parents=True, exist_ok=True)
    await pg.screenshot(path=str(path), omit_background=transparent)
    await pg.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        dens = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
        tile_bg = f"background:linear-gradient(160deg,{BG_TOP},{BG_BOTTOM})"
        for name, k in dens.items():
            # Adaptive icon foreground: 108dp canvas, mark inside the 66dp safe zone.
            fg = round(108 * k)
            await shot(b, RES / f"mipmap-{name}/ic_launcher_foreground.png", fg, fg,
                       page(fg, fg, MARK.format(size=round(fg * 0.62))))
            # Legacy square and round icons: 48dp.
            s = round(48 * k)
            for file, radius in (("ic_launcher.png", "22%"), ("ic_launcher_round.png", "50%")):
                tile = f'<div style="width:{s}px;height:{s}px;border-radius:{radius};{tile_bg};display:flex;align-items:center;justify-content:center">{MARK.format(size=round(s * 0.84))}</div>'
                await shot(b, RES / f"mipmap-{name}/{file}", s, s, page(s, s, tile))
            # Pre-Android-12 splash: dark background, mark centred (matches the in-app intro).
            for orient, (w, h) in (("port", (320, 480)), ("land", (480, 320))):
                W, H = round(w * k), round(h * k)
                await shot(b, RES / f"drawable-{orient}-{name}/splash.png", W, H,
                           page(W, H, MARK.format(size=round(124 * k)), SPLASH_BG), transparent=False)
        await shot(b, RES / "drawable/splash.png", 480, 320, page(480, 320, MARK.format(size=124), SPLASH_BG), transparent=False)
        # Android 12+ system splash icon: 240dp box, icon inside the inner 160dp circle.
        await shot(b, RES / "drawable-nodpi/splash_icon.png", 960, 960, page(960, 960, MARK.format(size=560)))
        await b.close()


asyncio.run(main())
