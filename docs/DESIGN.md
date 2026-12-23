# Wanderlap · Ride Invoice — Share Card Design Spec (V4)

---

## 1. Concept and trade-offs

The previous `src/share/card.js` rendered a generic dark-blue stats card. V4 turns each indoor ride into a **Ride Invoice**: a collectible, ready-to-post ticket for the ride.

To stay readable in Instagram Stories and other social feeds, V4 deliberately **drops anything that is noise**:
- Removed: road wetness, wind speed, running pace (`/km`), and redundant version/timestamp codes.
- Kept: **five comparable cycling metrics**: `DISTANCE` (km/mi), `TIME` (MM:SS / HH:MM:SS), `AVG SPEED` (km/h / mph), `POWER` (W) and `HEART RATE` (bpm).
- Kept for character: a city weather pill, the route title with climb / max grade, three `km/h` split rows, a total row, a coral `PAID · 領収済` stamp, and a barcode with `wanderlap.app` at the bottom.

| Aspect | Before (`main`) | After (V4 Ride Invoice) |
| :--- | :--- | :--- |
| **Canvas** | `1080 × 1920` (9:16 PNG) | `1080 × 1920`, matte-obsidian ticket outline with half-circle notches on both sides |
| **Map** | Dark-blue rectangle, 60 px grid, single blue line | Dark monochrome street grid with a glowing coral route (`#FF6B4A`) |
| **Top bar** | Line logo + `"Wanderlap"` | `WANDERLAP` wordmark (left) + weather pill, e.g. `TOKYO · 12°C RAIN` (right) |
| **Route title** | `"DAY X OF 365"` + checkpoint | Route name, e.g. `Shibuya → Tokyo Tower`, + `+184m · MAX 4.2%` |
| **Tear line** | None | Dashed tear line across the waist, joining the two notches |
| **Invoice header** | None | `WANDERLAP · RIDE INVOICE` in monospace small caps |
| **Core stats** | 3 (distance / time / avg speed) | **5 aligned bold tabular numbers**: `DISTANCE` / `TIME` / `AVG SPEED` / `POWER` / `HEART RATE` |
| **Splits** | None | 3 dot-leader split rows (`km/h`): distance · time · speed |
| **Total row** | None | Bold underlined total, e.g. `14.2 KM   38:12   +184m` |
| **Stamp** | None | Slightly tilted coral tag stamp: `PAID · 領収済` |
| **Footer** | Running totals + `"ONE LAP AT A TIME"` | Vector barcode + `wanderlap.app` |

---

## 2. Colour and type tokens

- **Outer background**: `#060709` (near black)
- **Ticket surface**: `#101216 → #0B0D11` (matte obsidian)
- **Ticket stroke and notches**: `rgba(255, 255, 255, 0.10)`
- **Accent (route and stamp)**: coral-orange `#FF6B4A` (outer glow `rgba(255, 107, 74, 0.34)`, inner core `#FFD6CC`)
- **Text levels**: primary `#F5F7FA` / secondary `#9BA4B5` / faint labels `#5E6778`
- **Fonts**: `Inter Variable` + monospace `ui-monospace` (numbers use `tabular-nums`)

---

## 3. Vertical layout grid (`1080 × 1920`)

1. `y: 72–1848`: ticket body (56 px side margins, 40 px corner radius, 32 px half-circle notches cut in on both sides at `y: 830`)
2. `y: 120–186`: `WANDERLAP` wordmark (left) + weather pill (right)
3. `y: 220–730`: dark monochrome street grid + glowing coral route + start/end dots
4. `y: 752–818`: route name and climb / grade (`+184m · MAX 4.2%`)
5. `y: 830`: dashed tear line joining the notches
6. `y: 874–916`: `WANDERLAP · RIDE INVOICE` header
7. `y: 944–1204`: five core stats (top row: `DISTANCE`, `TIME`, `AVG SPEED`; bottom row: `POWER`, `HEART RATE`)
8. `y: 1246–1468`: three `km/h` dot-leader split rows (e.g. `01 YOYOGI → SHIBUYA`)
9. `y: 1492–1572`: total row + tilted coral `PAID · 領収済` stamp on the right
10. `y: 1628–1800`: barcode + `wanderlap.app`

---

## 4. Compatibility and graceful fallbacks

- **Older rides without heart rate or power**: show `–` (never a fake value or `NaN`).
- **No climb / grade data**: show only the route name and omit the `+m · MAX %` part.
- **No split data**: derive three equal splits from `samples`; if there are no samples either, fall back to a single summary row without breaking the ticket layout.
- **No weather data**: the top-right pill shows only the city (e.g. `TOKYO`) or hides the temperature.

---

## 5. Sticker

`renderSticker` draws a second share format: a `1080 × 1920` PNG with a transparent background, to lay over a photo.

- **Content**: route line, city and country, route name (up to two lines), `DISTANCE` / `TIME` / `AVG SPEED`, the wordmark, and `DAY n` or `DEMO RIDE`. No heart rate or power.
- **Readability**: white text and the coral route carry a soft dark shadow, so they work on bright and dark photos. Nothing is painted behind them.
- **Free areas**: the top and bottom 250 px stay empty, where story apps put their own controls.
- **File name**: `wanderlap-day-n-sticker.png`, so it never overwrites the invoice.
