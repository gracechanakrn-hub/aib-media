# Valentine 2027 order page

LINE LIFF page for orders delivered 12-15 February 2027. It works with the "AIB Valentine" Apps Script
(`tracker/valentine/Code.gs` in the `all-in-bloom-automation` repository), which reads and writes the tracker.

- `?admin`: admin picks a customer and a bouquet (SKU, or customized with a photo) and enters the fee.
- `?order=CODE`: the customer adds delivery or pickup details, sees the fees, adds a slip, and later sees the Order ID
  and edits the delivery. Without a code it lists the customer's orders.
- `config.js`: LIFF ID and web app address. While either is empty the page runs on `demo.js` and saves nothing.
- `thai_address.json`: from the `thai-address-database` package (ISC licence).
- `fonts/`: Prompt, served from here so it does not depend on Google Fonts (SIL Open Font License).

Delivery fees, areas, bank details, pickup details and admins are in the tracker's `Form Settings` tab.
No customer data is stored here.
