// Settings for the All in Bloom delivery form. Edit these, commit, and the page updates in about a minute.
window.AIB_CONFIG = {
  // LIFF ID from LINE Developers → your LINE Login channel → LIFF tab (looks like "2001234567-AbCdEfGh").
  // Leave empty to run the page in test mode in a normal browser.
  LIFF_ID: "",

  // Make webhook that receives the form and writes it to the "Delivery Details" tab of the bouquet tracker.
  WEBHOOK_URL: "",

  // Earliest delivery day, counted from today in Bangkok. 0 = same day allowed, 1 = from tomorrow.
  MIN_LEAD_DAYS: 0,

  // Latest delivery day, counted from today.
  MAX_DAYS_AHEAD: 90,

  // Delivery time choices. "end" is when the slot closes; a same-day slot is hidden once that time has passed.
  TIME_SLOTS: [
    { label: "09:00 – 12:00", end: "12:00" },
    { label: "12:00 – 15:00", end: "15:00" },
    { label: "15:00 – 18:00", end: "18:00" },
    { label: "18:00 – 20:00", end: "20:00" },
  ],

  // Bouquets the customer can pick from. Leave empty and the form asks them to type the bouquet name instead.
  // Example: ["Pretty Angel", "Peony Season", "Garden Rose"]
  BOUQUETS: [],
};
