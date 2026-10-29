import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_sign_in/google_sign_in.dart';

import 'auth_service.dart';

/// Google Sign-In exchanged for a Firebase session; the API gets the Firebase ID token.
/// Not unit tested: it needs the founder's Firebase project (see the release task).
class FirebaseAuthService implements AuthService {
  FirebaseAuthService({FirebaseAuth? firebase, GoogleSignIn? google, this.serverClientId})
      : _firebase = firebase ?? FirebaseAuth.instance,
        _google = google ?? GoogleSignIn.instance;

  final FirebaseAuth _firebase;
  final GoogleSignIn _google;

  /// The Firebase "web client" OAuth id; without it Android returns no ID token.
  final String? serverClientId;

  Future<void>? _initialised;

  Future<void> _init() => _initialised ??= _google.initialize(serverClientId: serverClientId);

  @override
  Stream<bool> get signedIn => _firebase.authStateChanges().map((user) => user != null);

  @override
  bool get isSignedIn => _firebase.currentUser != null;

  @override
  Future<void> signInWithGoogle() async {
    await _init();
    final GoogleSignInAccount account;
    try {
      account = await _google.authenticate();
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled) return; // the user backed out; not an error
      rethrow;
    }
    final idToken = account.authentication.idToken;
    if (idToken == null) {
      throw StateError('Google returned no ID token; check GOOGLE_SERVER_CLIENT_ID');
    }
    await _firebase.signInWithCredential(GoogleAuthProvider.credential(idToken: idToken));
  }

  @override
  Future<void> signOut() async {
    await _firebase.signOut();
    await _init();
    await _google.signOut();
  }

  @override
  Future<void> deleteAccount() async {
    try {
      await _firebase.currentUser?.delete();
    } on FirebaseAuthException catch (e) {
      if (e.code == 'requires-recent-login') throw ReauthRequiredException();
      rethrow;
    }
    await _init();
    await _google.signOut();
  }

  @override
  Future<Map<String, String>> authHeaders() async {
    final token = await _firebase.currentUser?.getIdToken(); // refreshes an expired token
    return token == null ? {} : {'authorization': 'Bearer $token'};
  }
}
