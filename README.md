# Chef Padi — WhatsApp bot

Teaches you how to cook Nigerian dishes — eight so far: Jollof Rice, Rice and Beans, Pepper Soup, Indomie Special, Fried Rice, Beans Porridge, Egusi Soup and Efo Riro. Interactive, step-by-step, friendly — like cooking with a friend. English and Pidgin.

## v4 — what it is now

- **No pictures in v1:** text + voice only. Photos stay out for now, they can come back later.
- **Voice is human:** the user records the voiceover himself. No AI voice. See `VOICEOVER_GUIDE.md` — one short clip per step.
- **Precautions everywhere:** safety first, before every dish. Atarodo burns, hot oil splashes, don't leave the pot unattended, beans must be soft, turn off the gas, etc.
- **Remedies when it goes wrong:** type `help`, or `burnt` / `salty` / `hard` / `watery` / `peppery`, and the bot gives you a fix, then `back` to return to cooking.
- **Step-by-step, no skipping:** precautions → ready? → ingredients → ready? → Step 1 → `next` → Step 2 ... The bot never moves on until you say `next` / `done`. `repeat` and `back` work too.

## How a user chats with it

```
User: hi
Bot: 👋 Hello my friend! I am Chef Padi, your kitchen padi...
     1. Jollof Rice  2. Rice and Beans  3. Pepper Soup  4. Indomie Special
     5. Fried Rice  6. Beans Porridge  7. Egusi Soup  8. Efo Riro
User: pidgin
Bot: Good! I go talk Pidgin from now.
User: 1
Bot: ⚠️ Before we touch anything — safety first... Reply ready when you are safe to start.
User: ready
Bot: First, make we gather everything... You get all of them? Reply ready.
User: ready
Bot: Step 1 of 8 — Wash the rice... Reply next when you finish.
User: next
Bot: Good work! 👏 Step 2 of 8 — ...
User: help
Bot: Don't panic... 1. Too salty  2. Burnt at the bottom ...
```

## Run it (needs a WhatsApp number)

```bash
npm install
node index.js
# scan the QR code in your terminal with WhatsApp on your phone:
# WhatsApp > Settings > Linked devices > Link a device
```

First run creates an `auth/` folder — that is the WhatsApp session. Do not share it or commit it.

## Deploy on Railway

Same pattern as testbot: deploy from GitHub, the Dockerfile installs Node and runs `node index.js`. The QR code appears in Railway logs on first run — scan it quickly, it expires.

## Voice notes

Real human recordings only, by the user. Audio files will live in `audio/` as `<dish>-<lang>-step<N>.mp3` when recorded. AI TTS files are not used.
