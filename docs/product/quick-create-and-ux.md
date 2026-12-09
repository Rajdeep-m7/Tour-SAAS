# Quick itinerary creation, images, voice and ease of use

## 1. Target

A new user sends a first itinerary within **3 minutes** of entering their mobile number; a repeat user within **1 minute**. These are targets to test with real agency staff, not measured results.

## 2. Sign in

Mobile number → WhatsApp code → (new users only) agency name → home. No password, no email, no setup wizard before the first itinerary. Logo, GST, bank and rates are asked for when first needed.

## 3. Create in three screens

| Screen | The user does | The app does |
|---|---|---|
| 1. Trip | Place, nights, travellers, date. Or tap the mic and say it | Fills the fields |
| 2. Pick | Chooses a ready itinerary, or "start blank" | Shows matches for place and nights, with pictures |
| 3. Finish | Edits days, swaps pictures, sets price → **Send** | Autosaves, creates the share link |

**Price without setup:** the user can type a total or per-person price. Automatic pricing from hotel and vehicle rates is optional, for agencies that have entered them. A new agency has no rates, so requiring them would stop the first itinerary.

## 4. Ready itineraries

- **Your starter library** (all agencies, read-only): copied into the agency on use. Contains no prices.
- **Agency templates:** "Save as template" on any itinerary; "Copy" to reuse for another customer. Saving own templates is a paid feature.
- Reuses the current `PackageTemplate` and `DayPlanTemplate`.
- You need to write the starter content. Begin with your 20 most sold trips.

## 5. Picture library (your S3)

| | Free | Paid |
|---|---|---|
| Pick from your library | Yes | Yes |
| Upload own pictures | No | Yes |
| Cover chosen automatically from the place | Yes | Yes, can replace |

- Upload as `library/{place}/photo.jpg`; a super admin screen sets other spellings (Darjeeling, Darjiling), tags and switches pictures off.
- Keep a record of source and licence for every picture. Use only pictures you have the right to give to agencies.
- Private bucket served through a CDN, resized copies so pages stay small.
- The server checks the rule: a Free request using any other picture is refused.
- Agency uploads go under `org/{org_id}/` and are never visible to others. Move existing Cloudinary storage to S3 so there is one system.
- After a downgrade, pictures already on itineraries stay; new uploads stop.

## 6. Voice create

**Speak once, get a draft.** Not a back-and-forth voice conversation, which is slower, costs more and fails more often.

1. Tap mic: "Sikkim, 5 nights, two adults one child, 10 March, 3 star, Innova."
2. Speech to text (the current WhatsApp voice-note transcription can be reused).
3. AI turns it into fields and picks matching ready itineraries.
4. The user **checks the fields** and continues at screen 2.

- AI never sets prices or sends anything.
- Unclear or missing fields are left blank and highlighted.
- Test Hindi, Bengali, English and mixed speech with real recordings before release.
- Monthly limit per plan, because you pay per use. Delete audio after transcription and say in the privacy policy that an outside AI service processes it.

## 7. Ease of use rules

- Free users see only **Home, Itineraries, Customers, Settings**. Other menus appear with the plan.
- One main button per screen. Rare options under "More".
- Phone first; the same three screens on desktop with a live preview.
- Never lose work: autosave, undo.
- Plain words and clear errors ("Add a travel date"), in places where they can be fixed.
- A locked feature shows one line and an Upgrade button, without interrupting the task.
- First run opens a sample itinerary.
- Speed targets: screens under 2 seconds on 4G, picture search under 1 second, share page opens within 2 seconds.
- Before launch, watch 5 agency staff create an itinerary without help and fix where they stop.
