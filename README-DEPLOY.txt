# KINGTRADES.SITE deployment bundle

## Render Web Service
- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`
- Node version: 20+
- Environment variable: `DERIV_APP_ID` = your Deriv developer App ID

Upload/commit the files keeping this structure:
- `server.js`
- `package.json`
- `public/index.html` (existing dashboard HTML)
- `public/styles.css` (existing dashboard stylesheet)
- `public/app.js` (included here)

The root server serves `public/` and exposes `/api/deriv/otp`. The Personal Access Token is accepted for the OTP request only and is not written to disk or logged.

## Important
This release supports the secure OTP connection flow and live tick display. Trade execution and automatic order placement are deliberately disabled; the dashboard's trade button explains this. Verify everything in a Deriv demo account first. Trading can lose money.
