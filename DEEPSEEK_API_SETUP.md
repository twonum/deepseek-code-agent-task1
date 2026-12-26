# DeepSeek API Setup Guide (Step 0)

This guide explains how to set up a DeepSeek API key.
It explains how to get a DeepSeek API key in plain, simple English.
Follow the steps in order.

---

## 1. What You Are Setting Up

- This project uses the **official DeepSeek API** (`https://api.deepseek.com`).
- The required model is **`deepseek-v4-pro`**.
- DeepSeek API is **prepaid**. There is no monthly subscription.
- You add a small amount of money. You only pay for the tokens your app actually uses.

---

## 2. Create Your DeepSeek Platform Account

1. Open your browser and go to: https://platform.deepseek.com/
2. Click **Sign up** (or **Log in** if you already have an account).
3. Use your email address (or sign in with Google).
4. Verify your email address if DeepSeek asks you to.
5. Wait until you see the DeepSeek Platform dashboard.

---

## 3. Top Up Your Balance

1. In the left menu on the dashboard, click **Top up**.
2. Choose a top-up amount (see Section 4 below — we recommend **$5 USD**).
3. Choose your payment method and finish checkout.

### Minimum Top-Up Amount
- **Status: UNVERIFIED** on official public pages (`api-docs.deepseek.com` and `platform.deepseek.com`).
- Why: The Top up checkout page requires signing in, and DeepSeek's public pricing/FAQ pages do not state a fixed minimum USD amount.
- What to expect: Developers commonly report top-up options starting around **$2 to $10 USD**. Check the exact minimum shown on your Top up screen after you log in.

### Payment Methods from Pakistan
- **Status: UNVERIFIED** on official DeepSeek pages.
- DeepSeek does not publish a Pakistan-specific list of supported bank cards.
- The platform is widely reported to accept **Visa, Mastercard, PayPal, Alipay, and WeChat Pay**.

Here is the best order to try from Pakistan:
1. **Best first try — NayaPay (Visa) or SadaPay (Mastercard):**
   - Open your NayaPay or SadaPay app first.
   - Turn **ON** **International / Online Transactions** in card settings.
   - Keep **15% to 20% extra PKR** in your wallet above the USD amount. This covers exchange rates, card/FX fees, and taxes.
2. **Second try — Pakistani bank credit card:**
   - Examples: HBL, UBL, Bank Alfalah, MCB, Standard Chartered.
   - Turn **ON** international e-commerce in the bank app.
   - Call the bank helpline if the card is blocked for online USD payments.
   - Credit cards usually succeed more often than local debit cards.
3. **PayPal:**
   - PayPal is **not natively available in Pakistan**.
   - It only works if you or a relative abroad have a verified foreign PayPal account.
4. **Alipay / WeChat Pay:**
   - Mainly for users with accounts in China.

---

## 4. How Much Money You Need (About 2 Real Runs)

These prices are **verified** from the official page https://api-docs.deepseek.com/quick_start/pricing for **`deepseek-v4-pro`** (version `DeepSeek-V4-Pro-0813`):

| Token Type | Off-Peak Price (per 1M tokens) | Peak Price (per 1M tokens) |
| :--- | :--- | :--- |
| Input (Cache Hit) | $0.022 | $0.044 |
| Input (Cache Miss) | $0.66 | $1.32 |
| Output (includes thinking) | $1.98 | $3.96 |

- **Peak hours:** Monday to Friday, **01:00–04:00 UTC** and **06:00–10:00 UTC**.
  - In Pakistan time (PKT, UTC+5), Peak hours are **06:00–09:00 PKT** and **11:00–15:00 PKT**.
- **Off-Peak hours (50% cheaper):**
  - Monday to Friday **after 3:00 PM PKT (15:00 PKT)** (and 09:00–11:00 PKT).
  - **All day Saturday and Sunday** (and Chinese public holidays in full).

### Cost Estimate for This Task
- **Typical 1 real run:** about **$0.09 to $0.25 USD** (off-peak) or **$0.18 to $0.50 USD** (peak).
- **Worst-case 1 real run (before hard stop):** **$0.62 USD** at peak prices.
- **Our app's hard stop:** **$0.80 USD** per run. It cannot cross the **$1.00 USD** limit.
- **Total for 2 real runs:** typically **under $0.50 USD**. Absolute worst case: **$1.60 USD**.

### Recommended Top-Up
- Add **$5 USD** (about PKR 1,500 to 1,700 with bank/FX fees).
- If the platform shows a higher minimum preset (for example, $10 USD), pick the smallest preset shown.
- **Money-saving tip:** Do your 2 real runs **after 3:00 PM PKT** or on **Saturday/Sunday**. You pay **half price**.

---

## 5. Create and Protect Your API Key

1. In the left menu on https://platform.deepseek.com/, click **API keys**.
2. Click **Create new API key**.
3. Give it a simple name: `DeepSeekCodeAgent`.
4. Copy the key right away (it starts with `sk-`). DeepSeek only shows it **once**.
5. Save it safely on your PC in a private note or password manager **outside** `E:\DeepSeekCodeAgent`.

### Safety Rules (Very Important)
- **NEVER** paste your API key into this chat.
- **NEVER** save your API key inside any file in `E:\DeepSeekCodeAgent`.
- **NEVER** upload your API key to GitHub.
- In **Phase 3**, you will paste the key directly into the password box of the desktop app. The app keeps it in memory only.

---

## 6. Official Pages and YouTube Walkthroughs

All links below were checked and returned HTTP 200 OK during Step 0:

### Official DeepSeek Pages
- Official Platform (sign up, top up, API keys): https://platform.deepseek.com/
- Official Quick Start Guide: https://api-docs.deepseek.com/quick_start/your_first_api_call
- Official Models & Pricing: https://api-docs.deepseek.com/quick_start/pricing
- Official FAQ: https://api-docs.deepseek.com/faq

### YouTube Step-by-Step Videos
- **Video 1:** [How To Get Deepseek API Key - Step by Step (Dani's Tutorials)](https://www.youtube.com/watch?v=CpZFf6JkHgY)
- **Video 2:** [How to Get DeepSeek API Key (2026) (KodeBase)](https://www.youtube.com/watch?v=gzAADJ8_bm0)

> **Warning:** On YouTube, ignore videos that say *"Free DeepSeek API Key"* from third-party websites. This project uses the **official** DeepSeek API (`https://api.deepseek.com`).

---

## 7. Plan B (If Your Pakistani Card Is Refused)

Sometimes Pakistani cards fail on international AI billing pages. Try these options in order:

1. **Retry with NayaPay or SadaPay:** Double-check that International / Online Transactions are ON. Add at least 20% extra PKR balance and retry.
2. **Try a Pakistani bank credit card:** Call your bank's helpline and ask them to allow international online USD payments for 1 hour. Then retry.
3. **Ask a trusted friend or relative abroad (most reliable):** Ask someone in the US, UK, UAE, EU, or China to add **$5 USD** to your `platform.deepseek.com` account using their foreign Visa/Mastercard, foreign PayPal, or Alipay/WeChat Pay. Pay them back in PKR.
4. **Use a foreign virtual USD card you already own:** For example, a Payoneer or Wise virtual card.
5. **Last resort only:** Do **not** switch to OpenRouter or any reseller without permission, because `the specification` specifies the **official** DeepSeek API. If every payment method fails, email the project owner early, explain the Pakistan card restriction honestly, and ask for his guidance.
