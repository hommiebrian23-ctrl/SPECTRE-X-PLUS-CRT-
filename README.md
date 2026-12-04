# SPECTRE AI TRADING

Cloud-native AI automated trading terminal for MetaTrader 5 powered by direct HTTPS Cloud Broker APIs (**TickerAll** default, switchable to **MetaApi** or **Custom REST API** inside the Admin Console) — with zero Windows PC bridge required.

## 1. Push to GitHub & Build Your Android APK

1. Push this repository to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: SPECTRE AI Cloud Trading Terminal"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. Open your repository on GitHub → **Actions** → **Build & Publish Android APK** → click **Run workflow**.
3. Enter your deployed HTTPS website URL and run the workflow. GitHub Actions builds and publishes `spectre-ai-trading.apk` to **Releases**.
4. Open your live app → **Admin** → paste your GitHub repository URL and click **Use Releases APK**, then **Save Mobile APK Popup Settings**.
5. Share your website link with users — visitors opening the link automatically get a **Download Android APK** popup button on mobile.

## 2. Configure Cloud Broker API (TickerAll / MetaApi / Custom)

1. Open **Admin** inside the app (claim your initial admin password, or set `ADMIN_PASSCODE` in environment secrets for production).
2. Choose **TickerAll API** (default, `https://tickerall.com/dashboard/accounts`), **MetaApi Cloud**, or **Custom REST API**.
3. Paste your server-side API key (or configure `BROKER_API_KEY` in environment secrets) and click **Save Provider Config** → **Test & Sync Demo Accounts**.

## 3. Environment Variables

See `.env.example`:
- `GEMINI_API_KEY`: Gemini Vision key for the AI Chart Scanner.
- `ADMIN_PASSCODE`: Server-side passcode locking the Admin Console.
- `BROKER_API_KEY`: Optional default API key for TickerAll / MetaApi / Custom API.
- `APK_DOWNLOAD_URL`: Optional default direct HTTPS `.apk` download link.
