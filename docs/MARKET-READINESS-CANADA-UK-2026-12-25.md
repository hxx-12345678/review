# BeyondVyu: Canada and UK readiness, 2026-12-25

Checked against the code (client + server), the live site, and primary sources where they could be read. Builds on [PRODUCT-TEST-US-2026-12-25.md](PRODUCT-TEST-US-2026-12-25.md): everything that blocks the US blocks Canada and the UK too.

## Verdict

**Not ready to sell in either country today.** The product itself fits both markets and its core rule (ask every guest, no gating) matches UK and Canadian law. What stops a sale is operational:

| # | Blocker | Canada | UK | Who fixes it |
|---|---|---|---|---|
| 1 | Production backend down (`review-ewye.onrender.com` timed out again today; beyondvyu.com loads) | Blocks | Blocks | You (Render dashboard) |
| 2 | No way to take payment: Razorpay rejects non-INR; Stripe India is invite-only | Blocks | Blocks | You (Razorpay international, or a merchant of record) |
| 3 | Privacy policy and terms are written for India only (DPDP Act, Bengaluru courts); no data processing agreement for business customers | Fix before selling | **Blocks**: UK businesses must have an Article 28 processing contract with you | You + a lawyer; draft text can be prepared |
| 4 | French: guest flow now done; website, dashboard, emails and contract still English | English Canada OK; Québec not yet | n/a | Code (bigger job) |
| 5 | Texts: one US Twilio number for every country | Canadian carrier rules unconfirmed | UK guests would get texts from a US number | Config: add local numbers to a Twilio Messaging Service |

QR codes need none of item 5 and work in both countries on day one.

**Recommended order:** English Canada first (same phone system, same Google/Yelp rules, nearest to the US work), then the UK once the privacy policy and DPA exist, and Québec once the website and dashboard are in French.

## Fixed in this pass

| # | Problem | Fix | Proof |
|---|---|---|---|
| 1 | Canadian and UK guests saw India's language picker (Hinglish, Hindi, Marathi, Gujarati, Tamil…) as an extra step | Language follows the business's country: Canada English/French, US English/Spanish, UK and others English (+ the phone's language if French/Spanish). Step skipped outside India; a small switch sits on the details screen. `client/lib/guest-language.ts` | `guest-language.test.ts` |
| 2 | No French anywhere | Canadian French for every topic chip (all industries), the details and review screens, placeholders, voice prompts, AI drafts and talking points (server prompts ask for Québec-standard French with Canadian vocabulary), and both offline fallbacks | Tests: "Pour emporter / Livraison", "Stationnement", "Publier mon avis sur Google", `fr-CA` voice |
| 3 | When AI was unavailable, Spanish guests got an English sentence ("I liked the…") | Offline draft is written in the guest's language with their own translated chips: "J'ai apprécié : goût et saveur, fraîcheur." / "Podría mejorar: servicio." Gender-neutral French | Tests |
| 4 | CASL needs the sender's mailing address and a contact in every commercial text, or on a page the text links to | Guest page footer (outside India) now reads "Sent by {business}, {address} · {phone or website} · To stop texts, reply STOP" (in French/Spanish too). Review texts link to that page | Code; public payload now includes `website` |
| 5 | Pricing tax note mentioned only US sales tax and India GST | Adds UK VAT and Canadian GST/HST | n/a |
| 6 | Carrier warning said "US carriers" for Canadian numbers; send screen said only US/Canada texts carry STOP | Corrected; STOP is already appended to every non-India text | n/a |

Tests: client 26/26, server suite all pass, both `tsc --noEmit` clean. Not run in a browser: the local servers are down and restarting them is your call.

**Still English for French guests:** the first screen (star rating, before the language is known), the private-feedback form and the thank-you screen. Fine for English Canada; finish before Québec.

## Canada

**Law**
- **Google and Yelp rules are the same as the US.** The product's no-gating design already complies.
- **CASL (anti-spam).** A review text is very likely a "commercial electronic message". It needs consent, identification and an unsubscribe mechanism.
  - **Consent:** implied consent from a purchase covers it, and the product already asks the owner to confirm the guest agreed.
  - **Identification:** the regulation requires "the mailing address, and either a telephone number providing access to an agent or a voice messaging system, an email address or a web address" (SOR/2012-36, s.2(1)(d)), set out "clearly and prominently" (s.3). When that isn't practicable in the message, it may sit on a web page reached by a link in the message. Fix 4 does this.
  - **Unsubscribe:** STOP is handled in-app.
  - **Owner setup:** owners should enter a full street address (the CRTC reads "mailing address" as a valid civic or postal address, valid for 60 days).
- **Québec (Charter of the French Language, Bill 96).** Websites and commercial documents must be available in French. Commentators say this reaches SaaS sold to Québec businesses (interfaces, click-wrap terms) and that French customer support is expected; they cite a June 1, 2025 deadline. Secondary sources only, so confirm with the OQLF or a Québec lawyer before selling there.
  - 85.5% of Québec residents speak French at home at least regularly, and 22.6% of all Canadians do (Statistics Canada, 2021 Census).
- **Privacy (PIPEDA; Québec Law 25).**
  - The policy must name an accountable person and say data is stored in the US (Ohio). It already says the second; it doesn't cover PIPEDA.
  - Law 25 adds a privacy officer and an assessment before personal data leaves Québec.
- **Sales tax.**
  - Non-resident digital sellers must collect GST/HST on consumer (B2C) sales over C$30,000 a year under the simplified regime. B2B sales to registered businesses are handled by the customer.
  - BeyondVyu sells B2B, so registration is likely not required while sales stay B2B and you don't "carry on business in Canada". Confirm with an accountant, and collect the customer's GST/HST number at checkout.

**Texting.** Canada shares +1 with the US, and the code already reads Canadian numbers (416-555-0199 → +14165550199, tested).
- Twilio lists Canada at about $0.0083 per text plus carrier fees (third-party tracker, Sept 2026; check Twilio's own page).
- I could not confirm whether a US 10DLC number can send to Canadian numbers or what Canadian long-code registration Twilio requires. Ask Twilio before turning on Canadian texts; QR works meanwhile.

**Market.**
- Same Google-first review behaviour as the US.
- Competitors: Podium lists $399/month on Capterra.ca (currency not stated); Owner.com Canada is C$299 / C$599 per month.

## UK

**Law**
- **DMCC Act 2024 + CMA208 (fake reviews guidance, 4 April 2025).** This strongly supports the product. Paragraph 4.5: "Cherry picking positive reviews… might be done either through suppressing negative reviews that have been submitted or by encouraging just those who are satisfied to leave reviews." Paragraph 4.4(a)(iii) warns against "arbitrarily stopping and starting review invitations".
  - BeyondVyu shows every rating the same "Post on Google" button. **Use this in UK sales copy:** it is exactly the behaviour the CMA names.
  - Concealed incentivised reviews are also banned.
- **PECR (texts and email).** Under the soft opt-in, marketing texts to existing customers are allowed if every message says who sent it and how to opt out. The product already prefixes the business name and adds "Reply STOP to opt out." to every non-India text.
  - The ICO has no specific guidance on review requests, and its marketing guidance is under review after the Data (Use and Access) Act.
- **UK GDPR: the real gap.**
  1. The privacy policy needs UK GDPR content: lawful bases, rights, the right to complain to the ICO, and the US transfer mechanism (the UK–US data bridge, or the IDTA/addendum).
  2. Restaurants are controllers of their guests' data and BeyondVyu is their processor, so **each UK customer needs a data processing agreement (Article 28)**.
  3. Article 27: a non-UK company processing UK residents' data may need a UK representative. Ask a lawyer whether that applies to you as a processor.
- **VAT.** B2B digital services from an overseas supplier fall under the reverse charge: the UK business accounts for the VAT. **From 1 April 2027 the reverse charge applies only if the customer is VAT-registered.** For unregistered small businesses, you would have to charge UK VAT (register, or use a merchant of record).

**Texting.**
- Twilio UK costs about $0.04 per text (third-party 2026 estimates; check Twilio's page), roughly 5x the US.
- A text from a US number reaches a UK phone as an international number, and a guest's STOP reply would be an international text. **Add a UK number to a Twilio Messaging Service with country geo-matching.** The code already supports `TWILIO_MESSAGING_SERVICE_SID`, so this is configuration, not code.
- Don't use an alphanumeric sender for review texts: it can't receive STOP replies.

**Market.**
- WhatsApp was visited by 92% of UK online adults in May 2026, and Ofcom calls it the most widely used messaging service (Online Nation 2026).
- Unlike the US, **BeyondVyu's WhatsApp review requests are a real UK advantage.** Lead with WhatsApp there; the dashboard currently shows the "Core product" WhatsApp badge only to India businesses.
- UK review tools seen on Capterra UK range from $10 to $197/month, e.g. ReviewNudger $29 per location, GetMoreReviews $99.

## Pricing

**Done.** The US list ($29 / $59 / $99 / $249) is the anchor. Canada and the UK pay that price at today's exchange rate, rounded down to a local price ending in 9, billed in CAD and GBP. Analysis and sources: [REGIONAL-PRICING-2026-12-25.md](REGIONAL-PRICING-2026-12-25.md).

| Plan | USD | CAD | GBP |
|---|---|---|---|
| Starter (1 location) | 29 | 39 | 19 |
| Growth (3) | 59 | 79 | 39 |
| Pro (10) | 99 | 129 | 69 |
| Restaurant Group (5) | 249 | 339 | 189 |

1. **Local currency:** done. The business's country sets the billing currency.
2. **Ladder:** Restaurant Group (5 locations, $249) still costs more than Pro (10 locations, $99). It is now labelled the high-volume plan (3× Pro's AI credits). Your decision: give it more locations, or drop it.
3. **Texts cost you, not the owner.**
   - The pricing page says SMS goes "through your own SMS provider", but the code sends every text through BeyondVyu's single Twilio account.
   - At about $0.04 per UK text, 300 texts would cost about $12 (about £9) against a £19 Starter plan.
   - Either include a monthly text allowance per plan and charge for more, or change the page.
4. **Payment route.** Stripe in India is invite-only (since May 2024). Options:
   - **(a)** Ask Razorpay to enable international cards and currencies.
   - **(b)** Apply to a merchant of record such as Paddle. It calculates, collects and remits sales taxes (which removes the UK VAT 2027 problem and Canadian GST/HST questions); confirm it accepts Indian sellers and how it pays out.

## Sources

- CMA208 fake reviews guidance (paras 4.3–4.5, read in full): https://assets.publishing.service.gov.uk/media/67eeb64fe9c76fa33048c790/CMA208_-_Fake_reviews_guidance.pdf
- CASL regulations SOR/2012-36 (s.2(1)(d), s.3): https://laws-lois.justice.gc.ca/eng/regulations/SOR-2012-36/FullText.html; CRTC on "mailing address": https://crtc.gc.ca/eng/archive/2012/2012-548.htm; CASL FAQ: https://crtc.gc.ca/eng/com500/faq500.htm; texting guidance: https://ised-isde.canada.ca/site/canada-anti-spam-legislation/en/node/35
- Bill 96 (secondary): https://www.mccarthy.ca/en/insights/blogs/consumer-markets-perspectives/quebecs-bill-96-amending-french-language-legislation-has-been-adopted-how-your-business-affected, https://d-central.tech/bill-96-ai-french-language/, https://www.deepl.com/en/blog/translation-for-quebecs-bill-96
- French at home (2021 Census): https://www150.statcan.gc.ca/n1/daily-quotidien/220817/dq220817a-eng.htm
- GST/HST digital economy: https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/digital-economy.html, https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/digital-economy-gsthst/find-out-need-register.html
- UK VAT reverse charge and April 2027 reform: https://www.gov.uk/hmrc-internal-manuals/vat-place-of-supply-services/vatposs14300, https://www.gov.uk/government/publications/reverse-charge-on-supplies-received-from-abroad/reform-of-the-business-to-business-reverse-charge-for-supplies-of-services-from-overseas
- PECR soft opt-in: https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guide-to-pecr/electronic-and-telephone-marketing/, https://ico.org.uk/for-organisations/advice-for-small-organisations/direct-marketing-and-data-protection/marketing-and-data-protection-in-detail/
- UK GDPR Article 27: https://www.legislation.gov.uk/eur/2016/679/article/27
- Ofcom Online Nation 2026: https://www.ofcom.org.uk/siteassets/resources/documents/research-and-data/online-research/online-nation/2026/online-nation-2026-report.pdf
- Twilio SMS pricing (check live): https://www.twilio.com/en-us/sms/pricing/ca, https://www.twilio.com/en-us/sms/pricing/gb; estimates: https://textbee.dev/sms-pricing/twilio, https://apidog.com/blog/twilio-sms-api-cost
- Stripe India invite-only: https://support.stripe.com/questions/stripe-accounts-are-invite-only-in-india
- Paddle supported countries: https://developer.paddle.com/concepts/sell/supported-countries-locales
- Competitors: https://www.capterra.ca/software/164285/podium, https://www.owner.com/ca/pricing, https://www.capterra.co.uk/directory/31024/review-management/software
