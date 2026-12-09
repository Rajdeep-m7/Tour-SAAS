# Protecting your WhatsApp from spam and scams

Meta documentation read on 2026-12-08.

## 1. Virtual numbers

**Allowed if the number is** yours, has a country and area code, can receive an SMS or voice call, and is not already in use on WhatsApp. For internet (VoIP) numbers Meta rates SMS verification "not recommended" and voice "standard".

Setup (Meta Cloud API): get the number → add it to your WhatsApp account → verify by voice call → set the two-step PIN → submit the display name → create templates. With WAAgent, connect it in their setup; their documentation does not mention virtual numbers, so ask first. Pay the rental for as long as you use it: losing the number loses the connection.

**A virtual number alone does not protect your brand:**
- Sending limits are shared by **all numbers in one Meta business portfolio**.
- Meta restricts and disables **accounts**, and can remove a business immediately for scams.
- Customers see the display name, whatever the number type.
- Moving to new numbers to escape blocks or restrictions breaks Meta's rules.

## 2. How to separate risk

| Sender | Use | Set up |
|---|---|---|
| Login | Codes only | Its own portfolio if Meta confirms this is acceptable, otherwise its own WhatsApp account, plus a backup provider |
| Shared agency messages | Fixed templates only | Separate account and number |
| Agency's own | Their messages | Their portfolio, their risk |

Ask Meta (or your provider) whether a second portfolio for one business is acceptable and whether a restriction on one affects the other; the documentation does not say. This corrects the earlier plan, which assumed two numbers were enough.

**Launch limit:** a new portfolio may message only **250 different people in 24 hours**, rising to 2,000 and higher with verification and good quality. Login codes and shared messages can use this up. Complete business verification early.

## 3. The main threat

Someone signs up free with any mobile number, names the "agency" after a bank or a known company, and sends people an itinerary asking for money, **from your number**. The rules below are built around that.

## 4. Protection

### Before an agency may send from your number
- Creating itineraries and copying the link stay instant. **Sending from your number needs a one-time check:** GSTIN or business proof, or your manual approval.
- Block agency names that copy banks, government bodies or known brands; a name change is reviewed again.

### What can be sent
- Only your approved **utility** templates. No marketing, no free text.
- Variables (agency name, trip, phone) are length limited, with no links.
- The share link and its page are built by your server; no uploaded attachments.
- Bank and UPI details are left out of documents until the agency is verified.
- Every message names the agency and offers "reply STOP".

### How much (starting points, admin editable)
- First 7 days: 5 sends a day.
- The same customer: 2 a day from one agency.
- One recipient at a time; no list upload or bulk send.
- Monthly plan limit.
- "STOP" blocks that number for all shared sending.

### Login codes
- Limits per number and per IP address, captcha after repeats, Indian numbers only at first, daily spending cap with an alert.

### Watching
| Signal | Action |
|---|---|
| Many failed or undelivered sends | Pause that agency |
| STOP replies or complaints | Pause and review |
| Many new numbers in a short time | Hold for review |
| "Report this" on the share page | Review; hide the page if confirmed |
| Template paused or disabled by Meta | Stop using it, find who caused it |
| Number quality turns yellow | Tighten limits |
| Account violation or restriction notice | Stop all shared sending, appeal |

Meta provides notices for account restrictions and template status. Number quality should be checked on a schedule.

### Responding
- Switch to stop one agency, and one to stop all shared sending; login keeps working.
- Record of who sent what, to which number, with which document.
- Banned agencies are blocked by mobile number, GSTIN and payment details.
- Terms forbid spam and fraud and allow immediate suspension.
- Share page says: "Confirm with the agency before paying."

No set of rules stops every scam; these limit how much one bad account can do and how fast you notice.
