# KINGTRADES.SITE — Deriv Trading Terminal

A mobile-friendly Deriv synthetic-indices/options starter website with:
- Demo and real account connection via Deriv's current Options API OTP flow
- Live tick streaming for R_10, R_25, R_50, R_75 and R_100
- Manual CALL/PUT proposal and purchase flow
- A simple, transparent tick-momentum automation example
- A local rule-based trading helper
- Server-side one-request handling of the Deriv Personal Access Token

## Important limitations

1. This is a starter trading interface, not a licensed broker or exchange.
2. It does not provide M-Pesa deposits/withdrawals, custody, user registration, or a multi-user wallet.
3. The built-in assistant is rule-based, not a generative AI model. It does not predict prices.
4. The example automation uses a very simple momentum trigger. It can lose money and is not a proven strategy.
5. Real-money automation is enabled only after a second confirmation in the UI, but the safest way to test is on a Deriv demo account first.
6. The session safety caps are prototype controls, not a guarantee that losses cannot exceed them. A network interruption or an already-open contract can outlive the browser session.
7. The app currently assumes USD account currency and the five listed synthetic symbols. Check symbol availability and contract eligibility on your own Deriv account.

## Run locally

Requirements: Node.js 20 or later.

```bash
npm install
cp .env.example .env
```

Open `.env` and set `DERIV_APP_ID` to the App ID from your Deriv developer application. Then:

```bash
npm start
```

Open `http://localhost:3000`.

## Deriv setup

1. Sign in at https://developers.deriv.com/ and register a new application.
2. For this starter, create a Personal Access Token with the minimum `trade` scope only.
3. Add your App ID to the server environment variable `DERIV_APP_ID`.
4. In the site, choose Demo or Real, enter the corresponding Deriv account ID and paste the PAT.
5. The token is posted to this site's `/api/deriv/otp` endpoint only to obtain a short-lived, one-time WebSocket URL. The server does not store or log the token. The browser clears the token field after a successful connection.
6. Revoke the PAT in Deriv if you believe it has been exposed.

For a public commercial app, implement Deriv OAuth 2.0 Authorization Code + PKCE with server-side token exchange rather than asking each visitor to paste a PAT. This starter does not implement OAuth.

## Deploy to Render

1. Create a GitHub repository and upload this project (do not upload `.env`).
2. In Render, create a **Web Service** and connect the repository.
3. Build command: `npm install`
4. Start command: `npm start`
5. In Render Environment, add `DERIV_APP_ID` with your Deriv App ID.
6. Deploy. Render will provide an HTTPS URL.
7. Test the HTTPS URL using a Deriv demo account first.
8. To use `KINGTRADES.SITE`, buy/register the domain with a registrar, then add it in Render's Custom Domains and follow the DNS instructions shown by Render.

Alternative: Railway or another Node.js host can run this Express app. Static-only hosts such as GitHub Pages cannot run the `/api/deriv/otp` backend.

## Before public launch

- Replace PAT entry with OAuth 2.0 + PKCE.
- Add proper user accounts, secure server-side session management, rate limits, audit logs and monitoring.
- Add robust trade outcome reconciliation using Deriv's open-contract stream; do not assume a trade is a win/loss based only on the tick signal.
- Rework risk controls and test them under disconnects, slippage, rejected proposals and delayed responses.
- Review Deriv's current API terms and applicable Kenyan legal/regulatory requirements.
- Do not advertise guaranteed returns or claim that the built-in rule is predictive AI.

## API references

- Deriv authentication: https://developers.deriv.com/docs/intro/authentication/
- Deriv Options setup and OTP: https://developers.deriv.com/docs/options/
- WebSocket options: https://developers.deriv.com/docs/options/websocket/
- Trading operations: https://developers.deriv.com/docs/trading/
- Proposal: https://developers.deriv.com/docs/trading/proposal/
- Buy contract: https://developers.deriv.com/docs/trading/buy/
- Best practices: https://developers.deriv.com/docs/best-practices/
