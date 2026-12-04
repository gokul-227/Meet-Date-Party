# Payments Research: Meet-Date-Party (2026-12-04)

Status: research only, not legal advice. Fees and policies change often, so confirm each one with the provider in writing before signing. Items marked **[verify]** come from second-hand or older sources.

Owner context: solo developer, no company (individual or sole trader), $0 budget, country not yet confirmed. Stripe is already live as a sole trader for another project.

## TL;DR recommendation

1. **Now (SFW only):** Use **Stripe Connect** (Express accounts, or embedded components) for creator subscriptions, pay-per-view (PPV), tips and event tickets. Use **Stripe Billing** for the platform's own subscriptions. Keep a hard `ADULT_CONTENT_ENABLED=false` flag on the server. Build and test fully in Stripe **test mode**, which costs nothing.
2. **Dating:** This must be cleared with Stripe *before* going live. Stripe's restricted list covers "sexually oriented dating services". A non-sexual social and dating product is commonly accepted, but it is a reviewed category. Send Stripe support a description of the business model and get the approval in writing. Never use sexualised marketing or "hookup" wording.
3. **Adult (18+) creator content:** Keep it **off** until all of the following are true: (a) a company exists (UK Ltd or US LLC), (b) a high-risk processor (CCBill or Segpay) has approved it, (c) creator and performer identity, age and consent verification is in place, (d) user age assurance is in place for UK, US and EU, and (e) an adult-industry lawyer has reviewed it. Stripe, PayPal, Paddle, Lemon Squeezy and Razorpay all prohibit it. Running adult content through any of them gets the account terminated and the funds frozen, and puts the existing Stripe account for the other project at risk.
4. **Sandbox now, switch later:** Yes, this is fine and is the right approach. Put payments behind a `PaymentProvider` interface with these methods: `createCheckout`, `createSubscription`, `refund`, `payout/onboardCreator`, and `webhook → normalized events`. Keep the ledger internal: store amounts, fees and creator balances in your own DB rather than relying only on Stripe objects. That makes a second processor (CCBill or Segpay for adult content, Razorpay for India) a drop-in adapter.

## 1. Can an individual / sole proprietor use it?

| Provider | Individual / no company? | Notes |
|---|---|---|
| Stripe (Payments + Connect platform) | Yes, as "Individual / sole proprietor" in US, UK, EU and IN (IN needs PAN, a bank account in your name and RBI KYC docs; 2026 India document rules) | Already live for the owner. A separate Stripe account per business is recommended so a dispute on one doesn't freeze the other. |
| PayPal (Commerce Platform / Payouts) | Personal or business account as an individual: yes | Marketplace (Commerce Platform) needs partner approval. Dating and adult are restricted under the AUP. |
| Paddle (MoR) | Individuals accepted | Prohibits adult content. Not built for marketplace payouts to third parties. |
| Lemon Squeezy (MoR, Stripe-owned) | Individuals accepted | **Explicitly prohibits marketplaces, dating sites and sexual content.** Not usable. |
| Razorpay (+ Route for splits) | Yes, India only; individuals and freelancers supported; Route linked accounts can be `business_type: individual` with PAN | India-resident owner and INR. Adult is prohibited. |
| CCBill | Sole proprietors can apply in supported regions (per CCBill) | Adult-focused. Rolling reserve. Card-brand registration fees may apply. |
| Segpay | Small and new businesses OK (US, UK, EU) | 5% six-month rolling reserve (per Segpay FAQ). Most adult acquirers still prefer an incorporated entity. **[verify]** |
| Verotel, Epoch, CommerceGate, Corepay, Paxum | Generally expect a company plus KYC; Paxum is an e-wallet *for paying creators*, not a card acquirer | Pricing is quote-only, and adult pricing is commonly 10-15% **[verify]** |

## 2. SFW creator monetization (subs / PPV / tips / payouts)

- **Stripe Connect** is the standard fit. The platform charges the fan, takes an `application_fee`, and pays the creator out to their connected account. Stripe handles creator KYC and 1099-K/DAC7 tax reporting for Express and Custom accounts. Standard card pricing is roughly 2.9% + $0.30 in the US and about 1.5% + 20p for UK/EEA cards. Connect accounts where the platform handles pricing cost about $2 per monthly active account plus about 0.25% + $0.25 per payout **[verify on stripe.com/connect/pricing]**. There's no setup fee, so cost is **$0 upfront**.
- Stripe's restricted-business page says creators on approved platforms don't need individual prior approval, but they must still comply with the restricted list. In practice the platform has to moderate creators.
- **Merchants of Record (Paddle, Lemon Squeezy) are a poor fit.** They sell *your* software and don't pay third-party creators. Lemon Squeezy bans marketplaces and dating outright.
- **PayPal** works as a secondary fan-payment option, but marketplace payouts need Commerce Platform approval.
- **India:** Razorpay Route for INR splits. Stripe India has heavy KYC, and cross-border Connect has limits.
- Event tickets are low-risk under Stripe. Record the refund policy and event date, because disputes are more likely for events far in the future.

## 3. Dating as a high-risk category

- **Stripe:** "sexually oriented dating" is prohibited. Mainstream dating is generally accepted but reviewed. Ask in writing.
- **PayPal:** online dating is a *restricted* category that needs pre-approval.
- **Lemon Squeezy:** prohibited. **Paddle:** check the AUP; dating is generally not a fit.
- Card networks classify dating (MCC 7273) as high-risk. Visa and Mastercard monitor chargebacks closely, so aim for under 0.9% (Visa VAMP / Mastercard ECM thresholds). Add clear recurring-billing disclosures and easy cancellation (FTC "click-to-cancel" rules and state auto-renewal laws in the US; UK DMCC Act subscription rules from 2026).

## 4. Adult (18+) content

### Processors
| Processor | Typical cost | Reserve | Notes |
|---|---|---|---|
| CCBill | Quote; roughly 10.8-14.5% on the PSP model **[verify]** | Rolling reserve | No setup or monthly fee per reviews. Card-brand high-risk registration is billed through (Mastercard and Visa each charge roughly $500-1,000 per year) **[verify]** |
| Segpay | Quote **[verify]** | 5% for 6 months, rolling | Payment-facilitator model pays weekly in arrears |
| Verotel / Epoch / CommerceGate / Corepay | Quote; often 10-15% **[verify]** | Rolling 5-10% | Usually need a company and a compliance review |
| Crypto (e.g. NOWPayments, BTCPay self-hosted) | 0-1% | none | Avoids card rules but **does not remove** age-verification, 2257 or CSAM legal duties. Self-hosted BTCPay is $0. Poor UX and AML/tax obligations. |
| Creator payouts | Paxum, Segpay or CCBill payouts, bank wire | - | Creators need KYC |

### Card-network rules (apply via *any* acquirer)
- **Mastercard AN 5196 (Oct 2021):** documented age **and** identity verification of everyone depicted and every uploader, documented consent, review of content *before* publication, a complaint process (7 business days), an appeals and removal route for people depicted, and acquirer certification of these controls.
- **Visa Integrity Risk Program (VIRP, 2023):** adult content is a "Tier 1/2 high-integrity-risk" category. Merchants register, acquirers need approval, and there is mandatory monitoring and content controls.

### Legal obligations
- **US 18 U.S.C. §2257 / 28 CFR 75:** keep age and ID records for performers in sexually explicit content, with a custodian of records and a published statement. Also CSAM reporting to NCMEC under 18 U.S.C. §2258A, and the TAKE IT DOWN Act (2025), which requires removing non-consensual intimate imagery within 48 hours.
- **US state age verification:** about 20+ states (TX, UT, LA, VA, MS, FL, TN, and others) require age verification for sites with a substantial share of adult material. *Free Speech Coalition v. Paxton* (US Supreme Court, June 2025) upheld Texas HB 1181 under intermediate scrutiny, so these laws are enforceable.
- **UK Online Safety Act:** since 25 Jul 2025, services that host pornography must use "highly effective age assurance" (Part 5 or user-to-user duties). Ofcom is actively enforcing, with investigations in 2025-2026 and fines of up to 10% of global turnover or £18m. Separately, *all* user-to-user services, SFW ones included, need illegal-content and children's risk assessments.
- **EU DSA:** notice-and-action, trader traceability (KYC on business users/creators), and statements of reasons. Very large platforms aren't relevant at this scale, but the baseline duties apply. GDPR applies to ID and biometric data. Some member states (FR via Arcom, DE via KJM, IT) have their own age-verification mandates for adult content.
- **India:** IT Act s.67/67A criminalises publishing obscene or sexually explicit material electronically. **Adult creator content is effectively not viable for an India-based operator.**

## 5. Phased plan

| Phase | Scope | Processor | Cost |
|---|---|---|---|
| 0 (now) | Build everything against Stripe test mode, with the adapter interface and internal ledger | Stripe test | $0 |
| 1 (launch) | SFW subscriptions, PPV, tips and tickets. Dating reviewed by Stripe. Adult hard-disabled. Content moderation and 18+ gate for dating | Stripe Connect (+ Razorpay if India) | $0 upfront, fees per transaction |
| 2 (optional) | Adult creator content | CCBill or Segpay plus an age/ID vendor (Yoti, Veriff, VerifyMy) | Company formation (~£50 UK Ltd / ~$50-500 US LLC), legal review, brand registration fees, rolling reserve |

## Decisions the owner must make
1. **Country of residence and tax**, which determines Stripe entity, Razorpay eligibility and adult legality (India effectively rules out adult).
2. Use a **separate Stripe account** for Meet-Date-Party, or a separate profile under the existing sole-trader account? A separate account is recommended.
3. Approve contacting Stripe support for written confirmation that the dating plus creator model is accepted.
4. Confirm **adult content stays disabled** for launch, and whether Phase 2 is ever wanted. If so, it needs incorporation, budget and a lawyer.
5. Platform take rate (e.g. 10-20%) and who pays processing fees.
6. Refund and chargeback policy for PPV and tickets.

## Sources
- Stripe restricted businesses: https://stripe.com/legal/restricted-businesses
- Stripe restricted list FAQ: https://support.stripe.com/questions/prohibited-and-restricted-businesses-list-faqs
- Stripe Connect restricted FAQ (sexually oriented dating): https://support.stripe.com/embedded-connect/questions/restricted-business-list-faqs
- Stripe India 2026 document collection: https://support.stripe.com/questions/2026-document-collection-for-india-accounts
- Stripe RBI KYC guide: https://stripe.com/en-fi/guides/rbi-guidelines-kyc-direction
- Lemon Squeezy prohibited products: https://docs.lemonsqueezy.com/help/getting-started/prohibited-products
- Paddle/LS/Stripe restrictions overview: https://freemius.com/blog/payment-platform-restrictions-ai-apps/
- PayPal AUP: https://www.paypal.com/us/legalhub/acceptableuse-full
- Razorpay business types/KYC: https://razorpay.com/docs/payments/business-types-kyc-documents/
- Razorpay FAQ: https://razorpay.com/docs/payments/faqs
- Razorpay Route linked account: https://razorpay.com/docs/api/payments/route/create-linked-account-composite.md
- CCBill merchant accounts: https://ccbill.com/merchant-account , https://ccbill.com/doc/general-faqs/ , https://ccbill.com/doc/visa-and-mastercard-payment-processing-faqs/
- CCBill review: https://www.merchantmaverick.com/reviews/ccbill-review
- Segpay FAQ: https://segpay.com/?p=10339
- Corepay CCBill alternatives: https://corepay.net/articles/cc-bill-alternatives/
- Mastercard adult content policy (AN 5196): https://mastercard.com/news/perspectives/2021/protecting-our-network-protecting-you-preventing-illegal-adult-content-on-our-network
- Card brand requirements summary: https://verifymy.io/resources/regulation/card-brand-requirements
- Patreon processor 18+ requirements: https://support.patreon.com/hc/en-us/articles/8335146084877
- Ofcom age assurance duties: https://www.ofcom.org.uk/online-safety/pornography
- Ofcom enforcement programme: https://www.ofcom.org.uk/online-safety/protecting-children/enforcement-programme-to-protect-children-from-encountering-pornographic-content-through-the-use-of-age-assurance
- Ofcom 2026 age assurance report: https://www.gov.uk/government/publications/ofcom-report-on-the-use-of-age-assurance
- OSA overview: https://natlawreview.com/article/you-must-be-tall-click-online-safety-act-and-age-appropriate-access
- OSA 2027 risk map: https://www.jenner.com/en/news-insights/client-alerts/online-safety-act-the-2027-risk-map-for-regulated-companies
- Free Speech Coalition v. Paxton (2025) and US 2257 / TAKE IT DOWN details are from background knowledge, not fetched this session **[verify]**
