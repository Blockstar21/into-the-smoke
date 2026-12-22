// Firebase settings for Blake's games (one Firebase project shared by every game).
// Paste the values from Firebase console > Project settings > Your apps > Web app.
// These values are public by design: they only say WHICH Firebase project to talk to.
// What keeps saves private is the security rules in firestore.rules, not these values.
// While apiKey still says PASTE_HERE, games keep saving on the device only and the
// sign-in panel says accounts aren't set up yet.
export const firebaseConfig = {
  apiKey: "PASTE_HERE",
  authDomain: "PASTE_HERE.firebaseapp.com",
  projectId: "PASTE_HERE",
  storageBucket: "PASTE_HERE.firebasestorage.app",
  messagingSenderId: "PASTE_HERE",
  appId: "PASTE_HERE"
};
