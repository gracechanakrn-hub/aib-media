# Delivery details form

A LINE LIFF form the admin sends to a customer once an order is confirmed. The customer fills in the delivery date,
time slot, receiver name and mobile, bouquet, drop-off address and a note. Each submission becomes one row in the
"Delivery Details" tab of the AIB Monthly Bouquet Tracker.

Live at https://gracechanakrn-hub.github.io/aib-media/delivery/ once this folder is on `main`.

| File | What it is |
|---|---|
| `config.js` | Settings: LIFF ID, save URL, time slots, bouquet menu, how far ahead a customer can book |
| `index.html`, `app.js` | The form and its checks |
| `thai_address.json` | Province, district, sub-district and postcode list (from the `thai-address-database` package, ISC licence) |
| `apps-script.gs` | The script that lives inside the Google Sheet and writes the row |

## One-time setup

1. **Sheet script.** Open the tracker, Extensions > Apps Script, paste `apps-script.gs`, then Deploy > New deployment >
   Web app, Execute as "Me", Who has access "Anyone". Put the web app URL in `WEBHOOK_URL` in `config.js`.
2. **LIFF app.** In the LINE Developers console create a LINE Login channel, open its LIFF tab and add an app:
   size Full, endpoint URL = the live URL above, scopes `profile` and `chat_message.write`. Publish the channel.
   Put the LIFF ID in `LIFF_ID` in `config.js`.
3. Send customers `https://liff.line.me/<LIFF ID>`.

Until both values are filled in, the page runs in test mode and says so in a banner. Nothing is saved in test mode.

## What the form checks

- Date: a real date, not in the past, within `MAX_DAYS_AHEAD` days, always judged in Bangkok time.
- Time: one slot must be picked. Same-day slots that have already ended cannot be picked.
- Mobile: 10 digits starting 06, 08 or 09. `+66` is converted. Dashes are added while typing.
- Area: province, district and sub-district come from a list, so spelling is always right. The postcode is filled in.
- The sheet script repeats the checks, because the save URL is public.

No customer data is stored in this repository.
