/**
 * Chef Padi - WhatsApp bot, v3
 * Interactive, step-by-step, friendly - like cooking with a friend.
 *
 * Changes in v3 (user feedback 2026-12-06):
 * - Pictures OUT for now. Bot sends text + voice only in v1.
 *   Real photos stay in images/ for later, they are NOT sent.
 * - Voice: the USER records it himself. Audio files will be his
 *   recordings, one per step, in audio/<dish>-<lang>-step<N>.mp3
 *   See VOICEOVER_GUIDE.md for the recording script.
 * - Precautions everywhere: safety first, before ingredients.
 *   Bot shows precautions, waits for "ready", then ingredients,
 *   then one step at a time. It never skips a step, never moves
 *   on until you say "next" / "done". A friend that checks on you.
 *
 * Flow:
 *  hi / menu  -> greeting + menu
 *  1 / jollof, 2 / rice and beans -> photo + intro + ingredients, ask "ready?"
 *  ready / yes -> Step 1
 *  next / done -> next step, with encouragement
 *  repeat -> repeat current step
 *  back -> previous step
 *  menu -> back to menu
 *  english / pidgin -> switch language
 */
const fs = require('fs');
const path = require('path');
const makeWASocket = require('@whiskeysockets/baileys').default;
const { useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');

const RECIPES = JSON.parse(fs.readFileSync(path.join(__dirname, 'recipes.json'), 'utf8'));
// chat id -> { lang, dish, stage, step }
const chats = new Map();
function getChat(id) {
  if (!chats.has(id)) chats.set(id, { lang: 'english', dish: null, stage: 'menu', step: 0 });
  return chats.get(id);
}

function dishByText(text) {
  const t = text.toLowerCase();
  if (t.includes('jollof') || t.trim() === '1') return RECIPES.dishes[0];
  if (t.includes('rice and beans') || t.includes('rice & beans') || t.trim() === '2') return RECIPES.dishes[1];
  return null;
}

function t(lang, en, pg) { return lang === 'pidgin' ? pg : en; }

function greeting(lang) {
  return t(lang,
    `👋 Hello my friend! I am *Chef Padi*, your kitchen padi.\n\nI will cook with you, step by step, no rush. We will do it together.\n\n*What shall we cook today?*\n1️⃣ Jollof Rice — 60 mins, serves 4\n2️⃣ Rice and Beans — 70 mins, serves 4\n\nJust reply *1* or *2*, or type the name.\n\nYou can also type *Pidgin* if you want me to talk Pidgin.`,
    `👋 Hello my padi! Na me be *Chef Padi*, your kitchen padi.\n\nI go cook with you, step by step, no rush. We go do am together.\n\n*Wetin we go cook today?*\n1️⃣ Jollof Rice — 60 mins, e go serve 4 people\n2️⃣ Rice and Beans — 70 mins, e go serve 4 people\n\nJust reply *1* or *2*, or type the name.\n\nYou fit type *English* if you want me to talk English.`);
}

function ingredientsMsg(dish, lang) {
  const r = dish[lang];
  const lines = [];
  lines.push(`🍲 *${dish.name_en}* — ${r.intro}`);
  lines.push('');
  lines.push(t(lang, `⏱ ${dish.time_minutes} mins | Serves ${dish.servings} | ${dish.difficulty}`, `⏱ ${dish.time_minutes} mins | E go serve ${dish.servings} | ${dish.difficulty}`));
  lines.push('');
  lines.push(t(lang, 'First, let us gather everything. Here is what you need:', 'First, make we gather everything. Na wetin you need be this:'));
  r.ingredients.forEach(i => lines.push(`• ${i}`));
  lines.push('');
  lines.push(t(lang,
    'Do you have all of these? 😊\nReply *ready* when you are set, and I will take you to Step 1.\nIf you are missing something, just tell me — I will help you find a swap.',
    'You get all of them? 😊\nReply *ready* when you don set, and I go carry you go Step 1.\nIf something dey miss, just tell me — I go help you find wetin you fit use replace am.'));
  return lines.join('\n');
}

function precautionsMsg(dish, lang) {
  const r = dish[lang];
  const lines = [];
  lines.push(`🍲 *${dish.name_en}*`);
  lines.push('');
  lines.push(t(lang,
    'Before we touch anything — safety first. I am your padi, I will not let you hurt yourself in the kitchen. Please read this well:',
    'Before we touch anything — safety first. Na your padi I be, I no go let you hurt yourself for kitchen. Abeg read this well:'));
  r.precautions.forEach(p => lines.push(`⚠️ ${p}`));
  lines.push('');
  lines.push(t(lang,
    'I will not skip any step, and I will not rush you. We go one by one, together.\n\nReply *ready* when you have read this and you are safe to start.',
    'I no go skip any step, and I no go rush you. We go one by one, together.\n\nReply *ready* when you don read this and you safe to start.'));
  return lines.join('\n');
}

function remediesMsg(dish, lang) {
  const r = dish[lang];
  const lines = [];
  lines.push(t(lang,
    "Don't panic, my padi. 🤗 Almost everything in the kitchen can be fixed. Tell me what happened:",
    "No panic, my padi. 🤗 Almost everything for kitchen we fit fix am. Tell me wetin happen:"));
  r.remedies.forEach((rem, i) => lines.push(`${i + 1}. ${rem.problem}`));
  lines.push('');
  lines.push(t(lang,
    "Reply the number, or type the problem — e.g. *burnt*, *salty*, *hard*, *watery*, *peppery*.\nOr type *back* to go back to cooking.",
    "Reply the number, or type the problem — e.g. *burnt*, *salty*, *hard*, *watery*, *peppery*.\nOr type *back* to go back to cooking."));
  return lines.join('\n');
}

function remedyFor(dish, lang, text) {
  const r = dish[lang];
  const lower = text.toLowerCase().trim();
  // number?
  const n = parseInt(lower, 10);
  if (!isNaN(n) && n >= 1 && n <= r.remedies.length) return r.remedies[n - 1];
  const keywords = [
    ['salty', 'salt'], ['burnt', 'burn'], ['hard', 'undercook'], ['watery', 'mushy', 'mush'],
    ['peppery', 'pepper', 'hot'], ['sour', 'raw'], ['smoky', 'flavour', 'flavor', 'taste'], ['bitter']
  ];
  for (let i = 0; i < r.remedies.length; i++) {
    const prob = r.remedies[i].problem.toLowerCase();
    for (const group of keywords) {
      if (group.some(k => lower.includes(k) && prob.includes(k))) return r.remedies[i];
    }
    if (prob.includes(lower) || lower.includes(prob.split(' ')[0].toLowerCase())) return r.remedies[i];
  }
  return null;
}

function stepMsg(dish, lang, stepIdx) {
  const r = dish[lang];
  const total = r.steps.length;
  const lines = [];
  lines.push(t(lang,
    `Step ${stepIdx + 1} of ${total} — take your time, I am here with you. 🤗`,
    `Step ${stepIdx + 1} of ${total} — take your time, I dey here with you. 🤗`));
  lines.push('');
  lines.push(r.steps[stepIdx]);
  if (stepIdx === 0) lines.push('', t(lang, 'Easy start, right? You have got this.', 'Easy start, abi? You fit do am.'));
  lines.push('');
  if (stepIdx < total - 1) {
    lines.push(t(lang,
      'Did you do this step well? Take your time. When you finish, reply *next* and I will show you the next one — I will not move on until you say so.\nNeed me to repeat it? Reply *repeat*.\nSomething went wrong? Reply *help*.',
      'You do this step well? Take your time. When you finish, reply *next* and I go show you the next one — I no go move until you talk so.\nYou want make I repeat am? Reply *repeat*.\nSomething go wrong? Reply *help*.'));
  } else {
    lines.push(t(lang,
      'That is the last step! 🎉\nLeave it covered for 5 minutes, then taste it.\n\nHow does it taste? Tell me — and send me a photo if you can, I would love to see it!',
      'Na the last step be that! 🎉\nLeave am covered for 5 minutes, then taste am.\n\nHow e taste? Tell me — and send me photo if you fit, I go love to see am!'));
  }
  return lines.join('\n');
}

// Pictures are OUT for v1 (user request) - images/ stays on disk for later,
// but the bot does not send them.
function imageFor(dish) { return null; }

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const sock = makeWASocket({ auth: state });
  // Pairing code (no QR needed): set PHONE_NUMBER in Railway, e.g. 2348012345678
  // The bot logs an 8-digit code, you enter it in WhatsApp > Linked devices > Link with phone number instead.
  const PHONE_NUMBER = (process.env.PHONE_NUMBER || '').replace(/[^0-9]/g, '');
  let pairingRequested = false;
  if (!state.creds.registered && PHONE_NUMBER && !pairingRequested) {
    pairingRequested = true;
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(PHONE_NUMBER);
        console.log('PAIRING CODE for Chef Padi: ' + code);
        console.log('Enter this code in WhatsApp > Settings > Linked devices > Link with phone number instead.');
      } catch (e) { console.log('Pairing code failed: ' + e.message); }
    }, 3000);
  }
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', (u) => {
    const { connection, lastDisconnect, qr } = u;
    if (qr) qrcode.generate(qr, { small: true });
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed, reconnect:', shouldReconnect);
      if (shouldReconnect) setTimeout(start, 30000); // wait 30s, so pairing codes don't flood
    } else if (connection === 'open') console.log('Chef Padi connected to WhatsApp ✅');
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const m of messages) {
      if (!m.message || m.key.fromMe) continue;
      const from = m.key.remoteJid;
      const text = (m.message.conversation || m.message.extendedTextMessage?.text || '').trim();
      if (!text) continue;
      const lower = text.toLowerCase();
      const chat = getChat(from);

      if (lower === 'english' || lower === 'pidgin') {
        chat.lang = lower;
        await sock.sendMessage(from, { text: t(lower,
          'Lovely! I will speak English from now on. Type *menu* to start cooking.',
          'Good! I go talk Pidgin from now. Type *menu* to start cooking.') });
        continue;
      }
      if (['hi', 'hello', 'menu', 'start'].includes(lower)) {
        chat.stage = 'menu'; chat.dish = null; chat.step = 0;
        await sock.sendMessage(from, { text: greeting(chat.lang) });
        continue;
      }

      const dish = dishByText(lower);
      if (dish) {
        chat.dish = dish; chat.stage = 'precautions'; chat.step = 0;
        await sock.sendMessage(from, { text: precautionsMsg(dish, chat.lang) });
        continue;
      }

      if (chat.dish && (lower === 'ready' || lower === 'yes' || lower === 'i am ready' || lower === 'i don ready')) {
        if (chat.stage === 'precautions') {
          chat.stage = 'ingredients';
          await sock.sendMessage(from, { text: t(chat.lang,
            'Good, safety first. Now let us gather everything. I will list it all, nothing missing.',
            'Good, safety first. Now make we gather everything. I go list am all, nothing go miss.') });
          await sock.sendMessage(from, { text: ingredientsMsg(chat.dish, chat.lang) });
          continue;
        }
        if (chat.stage === 'ingredients') {
          chat.stage = 'cooking'; chat.step = 0;
          await sock.sendMessage(from, { text: t(chat.lang,
            'Perfect! Apron on, let us cook. 👩🏾‍🍳 I will not skip any step — we go one by one.',
            'Perfect! Wear apron, make we cook. 👩🏾‍🍳 I no go skip any step — we go one by one.') });
          await sock.sendMessage(from, { text: stepMsg(chat.dish, chat.lang, 0) });
          continue;
        }
      }
      if (chat.dish && chat.stage === 'cooking' && (lower === 'next' || lower === 'done' || lower === 'done next')) {
        if (chat.step < chat.dish[chat.lang].steps.length - 1) {
          chat.step += 1;
          await sock.sendMessage(from, { text: t(chat.lang, 'Nice work! 👏 On to the next one:', 'Good work! 👏 Make we go next one:') });
          await sock.sendMessage(from, { text: stepMsg(chat.dish, chat.lang, chat.step) });
        } else {
          await sock.sendMessage(from, { text: t(chat.lang, 'You are already done — enjoy your food! Type *menu* if you want to cook something else.', 'You don finish already — enjoy your food! Type *menu* if you want cook another thing.') });
        }
        continue;
      }
      if (chat.dish && lower === 'repeat') {
        const idx = chat.stage === 'cooking' ? chat.step : 0;
        await sock.sendMessage(from, { text: chat.stage === 'cooking' ? stepMsg(chat.dish, chat.lang, idx) : ingredientsMsg(chat.dish, chat.lang) });
        continue;
      }
      if (chat.dish && lower === 'back' && chat.step > 0) {
        chat.step -= 1;
        await sock.sendMessage(from, { text: stepMsg(chat.dish, chat.lang, chat.step) });
        continue;
      }

      if (chat.dish && ['help', 'problem', 'went wrong', 'something wrong', 'fix', 'e don spoil', 'it went wrong'].includes(lower)) {
        chat.stage = 'help';
        await sock.sendMessage(from, { text: remediesMsg(chat.dish, chat.lang) });
        continue;
      }
      if (chat.dish && chat.stage === 'help') {
        const rem = remedyFor(chat.dish, chat.lang, lower);
        if (rem) {
          await sock.sendMessage(from, { text: t(chat.lang,
            `Okay, we can fix this. 🤗\n\n*${rem.problem}*\n${rem.fix}\n\nTake a breath, try it, and tell me how it goes. When you are ready, reply *back* to go back to your step.`,
            `Okay, we fit fix am. 🤗\n\n*${rem.problem}*\n${rem.fix}\n\nTake breath, try am, and tell me how e go. When you ready, reply *back* to go back to your step.`) });
          continue;
        }
        if (lower === 'back') {
          chat.stage = 'cooking';
          await sock.sendMessage(from, { text: stepMsg(chat.dish, chat.lang, chat.step) });
          continue;
        }
      }
      if (chat.dish && ['burnt', 'salty', 'hard', 'watery', 'mushy', 'peppery', 'sour', 'bitter'].some(k => lower.includes(k))) {
        const rem = remedyFor(chat.dish, chat.lang, lower);
        if (rem) {
          await sock.sendMessage(from, { text: t(chat.lang,
            `Don't panic, we can fix this. 🤗\n\n*${rem.problem}*\n${rem.fix}`,
            `No panic, we fit fix am. 🤗\n\n*${rem.problem}*\n${rem.fix}`) });
          continue;
        }
      }

      await sock.sendMessage(from, { text: t(chat.lang,
        'Hmm, I did not catch that. 😊\nType *menu* to see the dishes, *next* to go to the next step, *repeat* if you want me to say it again, or *help* if something went wrong.',
        'Hmm, I no catch that one. 😊\nType *menu* to see the dishes, *next* to go next step, *repeat* if you want make I talk am again, or *help* if something go wrong.') });
    }
  });
}
start();
