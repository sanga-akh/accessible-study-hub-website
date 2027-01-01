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

export async function mayWritePosts(db, uid) {
  if (!uid) { return false; }
  const admin = await read(db, 'admins', uid);
  if (admin !== null) { return true; }
  const staff = await read(db, 'staff', uid);
  if (staff && staff.role === 'moderator') { return true; }
  const user = await read(db, 'users', uid);
  if (user && user.role === 'admin') { return true; }
  return false;
}
