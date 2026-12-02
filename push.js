// FA media – obavijesti na mobitel (push) i brojač prostora za videe.
// Ovo se ne mijenja ručno. GitHub ga sam postavlja u Firebase (Actions → "Firebase deploy").
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
const webpush = require('web-push');

admin.initializeApp();
const db = admin.firestore();
const RT = { serviceAccount: 'github-deploy@', memory: '256MB', timeoutSeconds: 60 };
const fn = () => functions.region('europe-west1').runWith(RT);
const APP_URL = 'https://footballarchitect.github.io/FA-media/';

// --- VAPID ključevi: stvore se sami jednom i čuvaju u Firestoreu (privatni dio klijenti ne mogu čitati)
let keys = null;
async function getKeys() {
  if (keys) return keys;
  const ref = db.doc('privatno/vapid');
  keys = await db.runTransaction(async t => {
    const s = await t.get(ref);
    if (s.exists && s.data().publicKey) return s.data();
    const k = webpush.generateVAPIDKeys();
    t.set(ref, k);
    return k;
  });
  await db.doc('postavke/push').set({ publicKey: keys.publicKey }, { merge: true });
  webpush.setVapidDetails('mailto:franevojkovic88@gmail.com', keys.publicKey, keys.privateKey);
  return keys;
}

// --- tko je član tima
async function memberEmails() {
  const s = await db.doc('postavke/tim').get();
  const list = (s.exists && Array.isArray(s.data().emails)) ? s.data().emails : [];
  return new Set(list.map(e => String(e).toLowerCase()).concat('franevojkovic88@gmail.com'));
}

// --- broj na ikoni: nepročitane poruke u chatu + nepročitane oznake
async function badgeFor(uid, chatSeen) {
  const [chat, notes] = await Promise.all([
    db.collection('chat').where('at', '>', chatSeen || 0).orderBy('at', 'desc').limit(99).get(),
    db.collection('obavijesti').where('to', '==', uid).where('read', '==', false).limit(99).get()
  ]);
  const c = chat.docs.filter(d => { const x = d.data(); return x.by !== uid && !x.deleted; }).length;
  return Math.min(99, c + notes.size);
}

async function sendTo(uid, payload) {
  await getKeys();
  const subs = await db.collection('korisnici').doc(uid).collection('push').get();
  await Promise.all(subs.docs.map(async d => {
    try {
      await webpush.sendNotification(d.data().sub, JSON.stringify(payload), { TTL: 86400, urgency: 'high' });
    } catch (e) {
      if (e && (e.statusCode === 404 || e.statusCode === 410)) await d.ref.delete().catch(() => {});
      else console.warn('push greška', uid, e && e.statusCode, e && e.body);
    }
  }));
}

const short = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// 1) Prvi put kad netko uključi obavijesti: napravi ključeve
exports.pushInit = fn().firestore.document('pushInit/{uid}').onCreate(async snap => {
  await getKeys();
  await snap.ref.delete().catch(() => {});
});

// 2) Nova poruka u chatu → obavijest svima osim pošiljatelja i onih koji su označeni (oni dobiju posebnu)
exports.chatPush = fn().firestore.document('chat/{id}').onCreate(async (snap, ctx) => {
  const m = snap.data() || {};
  if (m.deleted) return;
  const mentioned = new Set(Array.isArray(m.mentions) ? m.mentions : []);
  const [users, ok] = await Promise.all([db.collection('korisnici').get(), memberEmails()]);
  const from = users.docs.find(d => d.id === m.by);
  const name = (from && from.data().name) || 'Član tima';
  await Promise.all(users.docs.map(async u => {
    const x = u.data() || {};
    if (u.id === m.by || mentioned.has(u.id)) return;
    if (!x.email || !ok.has(String(x.email).toLowerCase())) return;
    const badge = await badgeFor(u.id, x.chatSeen);
    await sendTo(u.id, { title: 'FA chat · ' + name, body: short(m.text, 160), tag: 'fa-chat', badge, url: APP_URL + '?open=chat', kind: 'chat' });
  }));
});

// 3) Netko te označio s @ (u chatu ili komentaru) → posebna obavijest
exports.mentionPush = fn().firestore.document('obavijesti/{id}').onCreate(async (snap, ctx) => {
  const n = snap.data() || {};
  if (n.type !== 'mention' || !n.to) return;
  const [toDoc, fromDoc, ok] = await Promise.all([db.doc('korisnici/' + n.to).get(), db.doc('korisnici/' + n.from).get(), memberEmails()]);
  const to = toDoc.data() || {};
  if (!to.email || !ok.has(String(to.email).toLowerCase())) return;
  const name = (fromDoc.exists && fromDoc.data().name) || 'Član tima';
  const where = n.where === 'chat' ? 'u chatu' : ('u komentaru' + (n.itemTitle ? ' · ' + short(n.itemTitle, 40) : ''));
  const badge = await badgeFor(n.to, to.chatSeen);
  const url = APP_URL + (n.where === 'chat' ? '?open=chat' : '?open=item&id=' + encodeURIComponent(n.itemId || ''));
  await sendTo(n.to, { title: '@ ' + name + ' te označio/la ' + where, body: short(n.text, 160), tag: 'fa-ment-' + ctx.params.id, badge, url, kind: 'mention' });
});

// 4) Brojač prostora za videe i slike (da trošak ostane ispod 5 € mjesečno)
const BUCKET = 'football-architect-media.firebasestorage.app';
const kvota = db.doc('postavke/kvota');
exports.mediaAdded = fn().storage.bucket(BUCKET).object().onFinalize(async o => {
  await kvota.set({ bytes: admin.firestore.FieldValue.increment(Number(o.size) || 0), files: admin.firestore.FieldValue.increment(1) }, { merge: true });
});
exports.mediaDeleted = fn().storage.bucket(BUCKET).object().onDelete(async o => {
  await kvota.set({ bytes: admin.firestore.FieldValue.increment(-(Number(o.size) || 0)), files: admin.firestore.FieldValue.increment(-1) }, { merge: true });
});
