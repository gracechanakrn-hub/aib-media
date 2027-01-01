# Valentine 2027 order form

LINE LIFF form for orders delivered 12-15 February 2027. Customers pick a design, date, time slot, receiver and address,
and can reopen the same link to change them. It reads and writes the AIB Monthly Bouquet Tracker through the
"AIB Valentine" Apps Script (`tracker/valentine/Code.gs` in the `all-in-bloom-automation` repository).

- `config.js`: LIFF ID and web app address. While either is empty the page runs in demo mode and saves nothing.
- `?orders` in demo mode shows sample orders.
- `thai_address.json`: from the `thai-address-database` package (ISC licence).
- `fonts/`: Prompt, served from here so it does not depend on Google Fonts (SIL Open Font License).

No customer data is stored here.
