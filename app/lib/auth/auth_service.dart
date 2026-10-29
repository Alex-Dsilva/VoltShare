import '../api/api_client.dart';

/// Thrown by deleteAccount when the sign-in provider wants a fresh sign-in first (Firebase: requires-recent-login).
class ReauthRequiredException implements Exception {}

/// Who is signed in and how to prove it to the API.
abstract class AuthService implements TokenSource {
  /// Emits true when a user signs in and false when they sign out.
  Stream<bool> get signedIn;

  bool get isSignedIn;

  Future<void> signInWithGoogle();

  Future<void> signOut();

  /// Deletes the sign-in account itself (the server data is deleted separately through the API).
  Future<void> deleteAccount();
}
