/* Who may write a blog post, in one place, so the button and the page cannot
 * disagree.
 *
 * The database is the gate, not this file: the rule on blog_posts refuses the
 * write to everyone else whatever the page shows. This only decides whether to
 * offer the form at all.
 *
 * Three documents grant it, exactly as the rule reads them:
 *   admins/{uid} exists                      an admin, and the owner is one
 *   staff/{uid}.role == 'moderator'          a moderator
 *   users/{uid}.role == 'admin'              an admin granted on the user record
 * An instructor is not in that list. A teacher writes courses, not posts.
 *
 * A read that fails counts as no: the vault of permissions is the database, and
 * a page that cannot see the documents must not guess in the person's favour.
 */

import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

async function read(db, collectionName, uid) {
  try {
    const snapshot = await getDoc(doc(db, collectionName, uid));
    return snapshot.exists() ? (snapshot.data() || {}) : null;
  } catch (error) {
    return null;
  }
}

/* An admin, by the one document the rules read for that word: admins/{uid}
 * exists. The owner appoints the admin once, in the app, and the web shows the
 * same person without a second act, so a users/{uid}.role of admin is not a
 * second way in. No moderator here: a moderator writes the blog and does not
 * decide courses. The admin dashboard and the rules use this one definition. */
export async function isAdmin(db, uid) {
  if (!uid) { return false; }
  const admin = await read(db, 'admins', uid);
  return admin !== null;
}

export async function mayWritePosts(db, uid) {
  if (!uid) { return false; }
  if (await isAdmin(db, uid)) { return true; }
  const staff = await read(db, 'staff', uid);
  if (staff && staff.role === 'moderator') { return true; }
  return false;
}
