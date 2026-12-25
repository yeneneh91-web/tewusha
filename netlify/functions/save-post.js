// Saves a new post to the Firestore database from the server.
// Needs the environment variable FIREBASE_SERVICE_ACCOUNT (set in Netlify, never in this file).
const admin = require("firebase-admin");

if (!admin.apps.length) {
  const key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  admin.initializeApp({ credential: admin.credential.cert(key) });
}
const db = admin.firestore();

const reply = (statusCode, obj) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(obj)
});

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return reply(405, { error: "Use POST" });

  // The signed-in person must prove who they are.
  const token = (event.headers.authorization || "").replace("Bearer ", "");
  let user;
  try {
    user = await admin.auth().verifyIdToken(token);
  } catch (e) {
    return reply(401, { error: "not-signed-in" });
  }

  let body;
  try { body = JSON.parse(event.body || "{}"); } catch (e) { return reply(400, { error: "bad-request" }); }
  const p = body.post || {};

  const price = Number(p.price);
  if (!p.title || !(price > 0) || !p.place || !p.phone) return reply(400, { error: "missing-fields" });
  const photos = Array.isArray(p.photos) ? p.photos.slice(0, 6) : [];
  if (JSON.stringify(photos).length > 900000) return reply(413, { error: "photos-too-large" });

  const doc = {
    ownerUid: user.uid,
    ownerName: String(user.name || user.email || "Owner").slice(0, 60),
    title: String(p.title).slice(0, 80),
    cat: String(p.cat || "Other").slice(0, 40),
    price,
    place: String(p.place).slice(0, 60),
    phone: String(p.phone).slice(0, 20),
    desc: String(p.desc || "").slice(0, 300),
    photos,
    rented: false,
    calls: 0,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  };

  try {
    const ref = await db.collection("posts").add(doc);
    return reply(200, { id: ref.id });
  } catch (e) {
    return reply(500, { error: "save-failed" });
  }
};
